<?php

namespace App\Support;

use Illuminate\Support\Str;

/**
 * Password of the demo accounts (*@gesdoc.test). It is never written in the code: it comes
 * from GESDOC_DEMO_PASSWORD, otherwise it is drawn at random and shown once in the console.
 */
class DemoAccounts
{
    public const DOMAIN = '@gesdoc.test';

    public const MIN_LENGTH = 12;

    private ?string $password = null;

    public function password(): string
    {
        if ($this->password !== null) {
            return $this->password;
        }

        $configured = (string) config('gesdoc.demo_password');
        if ($configured !== '' && mb_strlen($configured) < self::MIN_LENGTH) {
            throw new \RuntimeException('GESDOC_DEMO_PASSWORD doit faire au moins '.self::MIN_LENGTH.' caractères.');
        }

        return $this->password = $configured !== '' ? $configured : Str::password(20, symbols: false);
    }

    public function generated(): bool
    {
        return (string) config('gesdoc.demo_password') === '';
    }
}
