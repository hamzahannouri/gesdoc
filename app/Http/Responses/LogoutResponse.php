<?php

namespace App\Http\Responses;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Laravel\Fortify\Contracts\LogoutResponse as LogoutResponseContract;

/** After sign-out, members go back to their cabinet's own sign-in page. */
class LogoutResponse implements LogoutResponseContract
{
    public const ATTRIBUTE = 'gesdoc.logout_slug';

    /** @param  Request  $request */
    public function toResponse($request): RedirectResponse
    {
        $slug = $request->attributes->get(self::ATTRIBUTE);

        return $slug ? redirect()->route('cabinet.login', $slug) : redirect('/');
    }
}
