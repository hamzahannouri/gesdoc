<?php

namespace App\Http\Controllers;

use App\Models\Cabinet;
use App\Services\Audit;
use Illuminate\Http\Request;

/** RG-ACC-02: a member of several cabinets switches without signing in again. */
class CabinetSwitchController extends Controller
{
    public function __invoke(Request $request, int $cabinet)
    {
        $membership = $request->user()->membershipFor($cabinet);
        abort_unless($membership, 403);

        $request->user()->forceFill(['current_cabinet_id' => $cabinet])->save();
        Audit::log('cabinet.switch', Cabinet::find($cabinet), cabinetId: $cabinet);

        return redirect()->route('dashboard');
    }
}
