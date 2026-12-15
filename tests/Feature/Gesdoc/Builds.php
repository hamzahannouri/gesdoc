<?php

namespace Tests\Feature\Gesdoc;

use App\Models\Act;
use App\Models\Cabinet;
use App\Models\Patient;
use App\Services\Sequence;

trait Builds
{
    protected function patient(Cabinet $cabinet, array $attributes = []): Patient
    {
        return $this->inCabinet($cabinet, function () use ($cabinet, $attributes) {
            $p = new Patient($attributes + ['last_name' => 'TEST', 'first_name' => 'Patient', 'sex' => 'F', 'birth_date' => '1980-01-01', 'phone' => '+212600000000']);
            $p->file_number = Sequence::nextFormatted($cabinet->id, 'patient', '', 5);
            $p->save();

            return $p;
        });
    }

    protected function act(Cabinet $cabinet, array $attributes = []): Act
    {
        return $this->inCabinet($cabinet, fn () => Act::create($attributes + ['code' => 'C', 'label' => 'Consultation', 'kind' => 'consultation', 'price_cents' => 25000]));
    }
}
