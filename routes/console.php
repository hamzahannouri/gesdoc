<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Data volume per cabinet for the platform dashboard (counts and bytes only).
Schedule::command('gesdoc:measure-usage')->dailyAt('03:00');
// Section 4.9: reminders. The service itself keeps to the 8:00-20:00 window (RG-RA-03).
Schedule::command('gesdoc:send-reminders')->everyFiveMinutes()->withoutOverlapping();
