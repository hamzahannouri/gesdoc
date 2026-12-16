<?php

namespace App\Http\Controllers;

use App\Http\Middleware\SetLocale;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** UP-03: switch between French and Arabic. */
class LocaleController extends Controller
{
    public function __invoke(Request $request)
    {
        $data = $request->validate(['locale' => ['required', Rule::in(SetLocale::SUPPORTED)]]);
        $request->user()?->update(['locale' => $data['locale']]);

        return back()->withCookie(cookie()->forever('locale', $data['locale']));
    }
}
