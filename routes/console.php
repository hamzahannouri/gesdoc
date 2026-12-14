<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Section 4.9: reminders. The service itself keeps to the 8:00-20:00 window (RG-RA-03).
Schedule::command('gesdoc:send-reminders')->everyFiveMinutes()->withoutOverlapping();

// Section 4.13: subscription lifecycle, once a day in the early morning.
Schedule::command('gesdoc:subscriptions')->dailyAt('03:30')->timezone('Africa/Casablanca')->withoutOverlapping();
