<?php

use App\Http\Controllers\AgendaController;
use App\Http\Controllers\AppointmentController;
use App\Http\Controllers\Auth\GoogleAuthController;
use App\Http\Controllers\BillingController;
use App\Http\Controllers\BrandingController;
use App\Http\Controllers\CabinetSwitchController;
use App\Http\Controllers\ConsultationController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DocumentController;
use App\Http\Controllers\ExpenseController;
use App\Http\Controllers\LocaleController;
use App\Http\Controllers\MedicalHistoryController;
use App\Http\Controllers\OfflineController;
use App\Http\Controllers\PatientController;
use App\Http\Controllers\Platform\PlatformCabinetController;
use App\Http\Controllers\Platform\PlatformController;
use App\Http\Controllers\PrescriptionController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\VerificationController;
use App\Http\Controllers\WaitingRoomController;
use Illuminate\Support\Facades\Route;

Route::post('locale', LocaleController::class)->name('locale.update');
Route::get('verifier/{token}', [VerificationController::class, 'show'])->middleware('throttle:30,1')->name('verify.show');
Route::get('hors-ligne', [OfflineController::class, 'page'])->name('offline.page');

// Phase 2: each cabinet has its own sign-in page and public branding images.
Route::get('c/{slug}/{kind}', [BrandingController::class, 'asset'])->whereIn('kind', ['logo', 'fond'])->middleware('throttle:120,1')->name('branding.asset');

// Google sign-in: only for accounts that already exist (no sign-up).
Route::middleware('guest')->group(function () {
    Route::get('c/{slug}', [BrandingController::class, 'login'])->name('cabinet.login');
    Route::get('auth/google', [GoogleAuthController::class, 'redirect'])->name('auth.google');
    Route::get('auth/google/callback', [GoogleAuthController::class, 'callback'])->name('auth.google.callback');
});

Route::middleware(['auth', '2fa'])->group(function () {
    Route::redirect('/', '/dashboard')->name('home');
    Route::get('dashboard', DashboardController::class)->name('dashboard');
    Route::post('cabinets/{cabinet}/switch', CabinetSwitchController::class)->name('cabinets.switch');
    Route::get('offline/snapshot', [OfflineController::class, 'snapshot'])->middleware('module:hors_ligne')->name('offline.snapshot');

    // 4.1 Agenda
    Route::middleware('can:agenda.read')->group(function () {
        Route::get('agenda', [AgendaController::class, 'index'])->name('agenda.index');
        Route::get('agenda/events', [AgendaController::class, 'events'])->name('agenda.events');
        Route::get('agenda/next-slot', [AgendaController::class, 'nextSlot'])->name('agenda.next-slot');
        Route::get('agenda/print', [AgendaController::class, 'print'])->name('agenda.print');
    });
    Route::middleware('can:agenda.write')->group(function () {
        Route::post('appointments', [AppointmentController::class, 'store'])->name('appointments.store');
        Route::put('appointments/{appointment}', [AppointmentController::class, 'update'])->name('appointments.update');
        Route::post('appointments/{appointment}/status', [AppointmentController::class, 'status'])->name('appointments.status');
        Route::post('appointments/{appointment}/urgent', [AppointmentController::class, 'urgent'])->name('appointments.urgent');
        Route::post('appointments/{appointment}/leave', [AppointmentController::class, 'leave'])->name('appointments.leave');
        Route::post('agenda/blocks', [AgendaController::class, 'storeBlock'])->name('agenda.blocks.store');
        Route::delete('agenda/blocks/{block}', [AgendaController::class, 'destroyBlock'])->name('agenda.blocks.destroy');
        Route::post('salle-attente/sans-rdv', [WaitingRoomController::class, 'walkIn'])->name('waiting-room.walk-in');
    });

    // 4.2 Waiting room
    Route::get('salle-attente', [WaitingRoomController::class, 'index'])->middleware('can:agenda.read')->name('waiting-room.index');
    Route::post('appointments/{appointment}/call', [WaitingRoomController::class, 'call'])->middleware('can:consult.perform')->name('appointments.call');

    // 4.3 Patients
    Route::middleware('can:patients.read')->group(function () {
        Route::get('patients', [PatientController::class, 'index'])->name('patients.index');
        Route::get('patients/search', [PatientController::class, 'search'])->name('patients.search');
        Route::get('patients/{patient}', [PatientController::class, 'show'])->name('patients.show');
    });
    Route::middleware('can:patients.write')->group(function () {
        Route::get('patients-nouveau', [PatientController::class, 'create'])->name('patients.create');
        Route::post('patients', [PatientController::class, 'store'])->name('patients.store');
        Route::post('patients/duplicates', [PatientController::class, 'duplicates'])->name('patients.duplicates');
        Route::get('patients/{patient}/edit', [PatientController::class, 'edit'])->name('patients.edit');
        Route::put('patients/{patient}', [PatientController::class, 'update'])->name('patients.update');
        Route::post('patients/{patient}/archive', [PatientController::class, 'archive'])->name('patients.archive');
    });
    Route::middleware('can:clinical.read')->group(function () {
        Route::get('patients/{patient}/export', [PatientController::class, 'export'])->name('patients.export');
    });
    Route::middleware('can:clinical.write')->group(function () {
        Route::post('patients/{patient}/history', [MedicalHistoryController::class, 'store'])->name('history.store');
        Route::put('history/{history}', [MedicalHistoryController::class, 'update'])->name('history.update');
        Route::delete('history/{history}', [MedicalHistoryController::class, 'destroy'])->name('history.destroy');
    });

    // 4.4 Consultation, 4.5 prescriptions, 4.6 documents
    Route::middleware('can:consult.perform')->group(function () {
        Route::post('patients/{patient}/consultations', [ConsultationController::class, 'start'])->name('consultations.start');
        Route::get('consultations/{consultation}', [ConsultationController::class, 'show'])->name('consultations.show');
        Route::put('consultations/{consultation}', [ConsultationController::class, 'update'])->name('consultations.update');
        Route::post('consultations/{consultation}/close', [ConsultationController::class, 'close'])->name('consultations.close');
        Route::post('consultations/{consultation}/addenda', [ConsultationController::class, 'addendum'])->name('consultations.addenda');
        Route::post('consultations/{consultation}/acts', [ConsultationController::class, 'addAct'])->name('consultations.acts.store');
        Route::post('performed-acts/{act}/cancel', [ConsultationController::class, 'cancelAct'])->name('performed-acts.cancel');
        Route::post('consultations/{consultation}/follow-up', [ConsultationController::class, 'followUp'])->name('consultations.follow-up');

        Route::post('consultations/{consultation}/prescriptions', [PrescriptionController::class, 'store'])->name('prescriptions.store');
        Route::put('prescriptions/{prescription}', [PrescriptionController::class, 'update'])->name('prescriptions.update');
        Route::delete('prescriptions/{prescription}', [PrescriptionController::class, 'destroy'])->name('prescriptions.destroy');
        Route::post('prescriptions/{prescription}/issue', [PrescriptionController::class, 'issue'])->name('prescriptions.issue');
        Route::post('prescriptions/{prescription}/correct', [PrescriptionController::class, 'correct'])->name('prescriptions.correct');
        Route::post('consultations/{consultation}/prescriptions/{prescription}/renew', [PrescriptionController::class, 'renew'])->name('prescriptions.renew');
        Route::post('prescription-templates', [PrescriptionController::class, 'saveTemplate'])->name('prescription-templates.store');
        Route::delete('prescription-templates/{template}', [PrescriptionController::class, 'destroyTemplate'])->name('prescription-templates.destroy');
        Route::get('medications/search', [PrescriptionController::class, 'searchMedications'])->name('medications.search');
        Route::get('exams/search', [PrescriptionController::class, 'searchExams'])->name('exams.search');

        Route::post('consultations/{consultation}/documents', [DocumentController::class, 'store'])->middleware('module:certificats')->name('documents.store');
    });
    Route::middleware('can:prescriptions.print')->group(function () {
        Route::get('prescriptions/{prescription}/print', [PrescriptionController::class, 'print'])->name('prescriptions.print');
        Route::get('documents/{document}/print', [DocumentController::class, 'print'])->name('documents.print');
    });

    // 4.7 Billing and cash desk
    Route::middleware('can:billing.read')->group(function () {
        Route::get('caisse', [BillingController::class, 'index'])->name('billing.index');
        Route::get('factures', [BillingController::class, 'invoices'])->name('billing.invoices');
        Route::get('factures/{invoice}/print', [BillingController::class, 'printInvoice'])->name('invoices.print');
        Route::get('caisse/sessions/{session}/print', [BillingController::class, 'printSession'])->name('cash-sessions.print');
    });
    Route::middleware('can:billing.write')->group(function () {
        Route::get('caisse/patients/{patient}', [BillingController::class, 'checkout'])->name('billing.checkout');
        Route::post('caisse/patients/{patient}/invoices', [BillingController::class, 'storeInvoice'])->name('invoices.store');
        Route::post('factures/{invoice}/payments', [BillingController::class, 'pay'])->name('invoices.pay');
        Route::post('factures/{invoice}/cancel', [BillingController::class, 'cancel'])->name('invoices.cancel');
        Route::post('caisse/sessions', [BillingController::class, 'openSession'])->name('cash-sessions.open');
    });
    Route::post('caisse/sessions/{session}/close', [BillingController::class, 'closeSession'])->middleware('can:cash.close')->name('cash-sessions.close');

    // FA-07 / FA-08 Expenses and monthly export
    Route::middleware(['can:expenses.manage', 'module:depenses'])->group(function () {
        Route::get('depenses', [ExpenseController::class, 'index'])->name('expenses.index');
        Route::post('depenses', [ExpenseController::class, 'store'])->name('expenses.store');
        Route::delete('depenses/{expense}', [ExpenseController::class, 'destroy'])->name('expenses.destroy');
        Route::get('depenses/export', [ExpenseController::class, 'export'])->name('expenses.export');
    });

    // 4.12 Users and cabinet settings
    Route::middleware('can:settings.read')->group(function () {
        Route::get('parametres/{tab?}', [SettingsController::class, 'index'])
            ->where('tab', 'cabinet|equipe|horaires|actes|modeles|journal|export')->name('cabinet-settings.index');
    });
    Route::middleware('can:settings.write')->group(function () {
        Route::put('parametres/cabinet', [SettingsController::class, 'updateCabinet'])->name('cabinet-settings.update');
        Route::post('parametres/identite', [BrandingController::class, 'update'])->name('cabinet-settings.branding');
        Route::put('parametres/horaires/{doctor}', [SettingsController::class, 'updateSchedule'])->name('cabinet-settings.schedule');
        Route::post('parametres/types-rdv', [SettingsController::class, 'saveAppointmentType'])->name('appointment-types.save');
        Route::post('parametres/actes', [SettingsController::class, 'saveAct'])->name('acts.save');
        Route::post('parametres/modeles', [SettingsController::class, 'saveTemplate'])->name('document-templates.save');
    });
    Route::middleware('can:users.manage')->group(function () {
        Route::post('parametres/equipe', [SettingsController::class, 'invite'])->name('members.invite');
        Route::put('parametres/equipe/{membership}', [SettingsController::class, 'updateMember'])->name('members.update');
    });
    Route::get('parametres/export/telecharger', [SettingsController::class, 'export'])->middleware('can:data.export')->name('cabinet-settings.export');
});

// Platform administration (super-admin). No route here reads patient data.
Route::middleware(['auth', '2fa', 'platform'])->prefix('plateforme')->name('platform.')->group(function () {
    Route::get('/', [PlatformController::class, 'dashboard'])->name('dashboard');
    Route::get('cabinets', [PlatformCabinetController::class, 'index'])->name('cabinets.index');
    Route::get('cabinets/nouveau', [PlatformCabinetController::class, 'create'])->name('cabinets.create');
    Route::post('cabinets', [PlatformCabinetController::class, 'store'])->name('cabinets.store');
    Route::get('cabinets/{cabinet}', [PlatformCabinetController::class, 'show'])->name('cabinets.show');
    Route::put('cabinets/{cabinet}', [PlatformCabinetController::class, 'update'])->name('cabinets.update');
    Route::put('cabinets/{cabinet}/abonnement', [PlatformCabinetController::class, 'updateSubscription'])->name('cabinets.subscription');
    Route::post('cabinets/{cabinet}/paiements', [PlatformCabinetController::class, 'recordPayment'])->name('cabinets.payments');
    Route::post('cabinets/{cabinet}/mesure', [PlatformCabinetController::class, 'measure'])->name('cabinets.measure');
    Route::post('cabinets/{cabinet}/membres/{user}/lien-mot-de-passe', [PlatformCabinetController::class, 'sendResetLink'])->name('cabinets.reset-link');
    Route::get('plans', [PlatformController::class, 'plans'])->name('plans.index');
    Route::post('plans', [PlatformController::class, 'savePlan'])->name('plans.save');
});

require __DIR__.'/settings.php';
