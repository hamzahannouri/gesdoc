<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\Cabinet;
use App\Models\Patient;
use App\Support\CurrentCabinet;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_are_redirected_to_the_login_page()
    {
        $response = $this->get(route('dashboard'));
        $response->assertRedirect(route('login'));
    }

    public function test_authenticated_users_can_visit_the_dashboard()
    {
        $user = $this->member();
        $this->actingAs($user);

        $response = $this->get(route('dashboard'));
        $response->assertOk();
    }

    public function test_activity_covers_whole_days_and_compares_with_the_previous_period()
    {
        $user = $this->member();
        $cabinet = Cabinet::find($user->current_cabinet_id);
        $this->inCabinet($cabinet, function () use ($user) {
            $patient = new Patient(['last_name' => 'TEST', 'first_name' => 'Ali', 'sex' => 'M']);
            $patient->file_number = '00001';
            $patient->save();
            $tz = app(CurrentCabinet::class)->cabinet()->timezone;
            foreach ([[2, 'done'], [3, 'no_show'], [10, 'done'], [0, 'planned']] as [$daysAgo, $status]) {
                $start = CarbonImmutable::now($tz)->startOfDay()->subDays($daysAgo)->setTime(10, 0)->utc();
                Appointment::create([
                    'doctor_id' => $user->id, 'patient_id' => $patient->id, 'starts_at' => $start, 'ends_at' => $start->addMinutes(20),
                    'status' => $status, 'created_by' => $user->id,
                ]);
            }
        });

        $this->actingAs($user)->get(route('dashboard', ['period' => 7]))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('analytics.period', 7)
                ->where('analytics.kpis.consultations.current', 1)   // 2 days ago; today's planned visit is left out
                ->where('analytics.kpis.consultations.previous', 1)  // 10 days ago
                ->where('analytics.kpis.no_show_rate.current', 50)   // 1 no-show out of 2 booked
                ->has('analytics.kpis.revenue'));
    }

    public function test_activity_hides_money_from_roles_without_billing_access()
    {
        $cabinet = $this->makeCabinet();
        $this->member('titulaire', $cabinet);
        $collab = $this->member('collaborateur', $cabinet);

        $this->actingAs($collab)->get(route('dashboard', ['period' => 999]))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('analytics.period', 30)
                ->where('analytics.kpis.revenue', null)
                ->where('analytics.methods', null));
    }
}
