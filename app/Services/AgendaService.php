<?php

namespace App\Services;

use App\Models\AgendaBlock;
use App\Models\Appointment;
use App\Models\Cabinet;
use App\Models\DoctorSchedule;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

class AgendaService
{
    public function __construct(private Cabinet $cabinet) {}

    public function tz(): string
    {
        return $this->cabinet->timezone ?: 'Africa/Casablanca';
    }

    /**
     * Working intervals of a doctor for a local date, as UTC [start, end] pairs.
     *
     * @return Collection<int, array{0: CarbonImmutable, 1: CarbonImmutable}>
     */
    public function workingIntervals(int $doctorId, CarbonImmutable $localDate): Collection
    {
        return DoctorSchedule::query()
            ->where('doctor_id', $doctorId)
            ->where('weekday', $localDate->isoWeekday())
            ->orderBy('starts_at')
            ->get()
            ->map(fn (DoctorSchedule $s) => [
                CarbonImmutable::parse($localDate->format('Y-m-d').' '.$s->starts_at, $this->tz())->utc(),
                CarbonImmutable::parse($localDate->format('Y-m-d').' '.$s->ends_at, $this->tz())->utc(),
            ]);
    }

    /** Blocks (leave, visits, holidays) for a doctor that overlap a period. */
    public function blocksBetween(int $doctorId, CarbonImmutable $from, CarbonImmutable $to): Collection
    {
        return AgendaBlock::query()
            ->where(fn ($q) => $q->where('doctor_id', $doctorId)->orWhereNull('doctor_id'))
            ->where('starts_at', '<', $to)
            ->where('ends_at', '>', $from)
            ->get();
    }

    public function isWithinWorkingHours(int $doctorId, CarbonImmutable $start, CarbonImmutable $end): bool
    {
        $local = $start->setTimezone($this->tz())->startOfDay();

        return $this->workingIntervals($doctorId, $local)
            ->contains(fn ($i) => $start->gte($i[0]) && $end->lte($i[1]));
    }

    public function isBlocked(int $doctorId, CarbonImmutable $start, CarbonImmutable $end): bool
    {
        return $this->blocksBetween($doctorId, $start, $end)->isNotEmpty();
    }

    /**
     * AG-01 / P-03: first free slot of the given duration for a doctor, from a moment, within N days.
     * Returns the UTC start, or null.
     */
    public function nextFreeSlot(int $doctorId, int $durationMinutes, ?CarbonImmutable $from = null, int $days = 30): ?CarbonImmutable
    {
        $from = ($from ?? CarbonImmutable::now())->utc();
        // Slots start on a 5-minute grid.
        $from = $from->addMinutes((5 - $from->minute % 5) % 5)->startOfMinute();
        $day = $from->setTimezone($this->tz())->startOfDay();

        for ($i = 0; $i < $days; $i++) {
            $date = $day->addDays($i);
            $intervals = $this->workingIntervals($doctorId, $date);
            if ($intervals->isEmpty()) {
                continue;
            }
            $dayStart = $intervals->min(fn ($x) => $x[0]);
            $dayEnd = $intervals->max(fn ($x) => $x[1]);
            $busy = Appointment::query()
                ->where('doctor_id', $doctorId)
                ->whereIn('status', ['planned', 'confirmed', 'arrived', 'in_consultation'])
                ->where('starts_at', '<', $dayEnd)->where('ends_at', '>', $dayStart)
                ->get(['starts_at', 'ends_at'])
                ->map(fn ($a) => [CarbonImmutable::parse($a->starts_at), CarbonImmutable::parse($a->ends_at)])
                ->merge($this->blocksBetween($doctorId, $dayStart, $dayEnd)
                    ->map(fn ($b) => [CarbonImmutable::parse($b->starts_at), CarbonImmutable::parse($b->ends_at)]))
                ->sortBy(fn ($x) => $x[0]->timestamp)->values();

            foreach ($intervals as [$start, $end]) {
                $cursor = $start->max($from);
                while ($cursor->addMinutes($durationMinutes)->lte($end)) {
                    $slotEnd = $cursor->addMinutes($durationMinutes);
                    $conflict = $busy->first(fn ($b) => $b[0]->lt($slotEnd) && $b[1]->gt($cursor));
                    if (! $conflict) {
                        return $cursor;
                    }
                    $cursor = $conflict[1]->max($cursor->addMinutes(5));
                    $cursor = $cursor->addMinutes((5 - $cursor->minute % 5) % 5)->startOfMinute();
                }
            }
        }

        return null;
    }

    /**
     * PP-01: every free slot of a duration for a doctor, day by day, from a moment.
     * Slots follow each other from the start of each working period; after a busy period
     * the next slot starts on the following 5-minute mark.
     *
     * @return array<string, list<CarbonImmutable>> local date (Y-m-d) => UTC starts
     */
    public function freeSlots(int $doctorId, int $durationMinutes, CarbonImmutable $from, int $days, ?int $ignoreAppointmentId = null): array
    {
        $from = $from->utc();
        $day = $from->setTimezone($this->tz())->startOfDay();
        $result = [];

        for ($i = 0; $i < $days; $i++) {
            $date = $day->addDays($i);
            $intervals = $this->workingIntervals($doctorId, $date);
            if ($intervals->isEmpty()) {
                continue;
            }
            $dayStart = $intervals->min(fn ($x) => $x[0]);
            $dayEnd = $intervals->max(fn ($x) => $x[1]);
            $busy = Appointment::query()
                ->where('doctor_id', $doctorId)
                ->when($ignoreAppointmentId, fn ($q) => $q->whereKeyNot($ignoreAppointmentId))
                ->whereIn('status', ['planned', 'confirmed', 'arrived', 'in_consultation'])
                ->where('starts_at', '<', $dayEnd)->where('ends_at', '>', $dayStart)
                ->get(['starts_at', 'ends_at'])
                ->map(fn ($a) => [CarbonImmutable::parse($a->starts_at), CarbonImmutable::parse($a->ends_at)])
                ->merge($this->blocksBetween($doctorId, $dayStart, $dayEnd)
                    ->map(fn ($b) => [CarbonImmutable::parse($b->starts_at), CarbonImmutable::parse($b->ends_at)]));

            $slots = [];
            foreach ($intervals as [$start, $end]) {
                $cursor = $start;
                while ($cursor->addMinutes($durationMinutes)->lte($end)) {
                    $slotEnd = $cursor->addMinutes($durationMinutes);
                    $conflict = $busy->filter(fn ($b) => $b[0]->lt($slotEnd) && $b[1]->gt($cursor))->sortByDesc(fn ($b) => $b[1]->timestamp)->first();
                    if ($conflict) {
                        $next = $conflict[1]->max($cursor->addMinutes(5));
                        $cursor = $next->addMinutes((5 - $next->minute % 5) % 5)->startOfMinute();

                        continue;
                    }
                    if ($cursor->gte($from)) {
                        $slots[] = $cursor;
                    }
                    $cursor = $slotEnd;
                }
            }
            if ($slots !== []) {
                $result[$date->format('Y-m-d')] = $slots;
            }
        }

        return $result;
    }
}
