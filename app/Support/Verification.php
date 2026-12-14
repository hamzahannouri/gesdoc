<?php

namespace App\Support;

use BaconQrCode\Renderer\Color\Rgb;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\Fill;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Support\Str;

/**
 * OR-07: verification QR codes on printed documents.
 * The token is random and unguessable; the check page shows no medical content.
 */
class Verification
{
    public static function token(): string
    {
        return Str::random(32);
    }

    public static function url(string $token): string
    {
        return route('verify.show', $token);
    }

    public static function qrSvg(string $token, int $size = 96): string
    {
        $svg = (new Writer(new ImageRenderer(
            new RendererStyle($size, 1, null, null, Fill::uniformColor(new Rgb(255, 255, 255), new Rgb(0, 0, 0))),
            new SvgImageBackEnd,
        )))->writeString(self::url($token));

        // Drop the XML prolog so the SVG can sit inline in HTML.
        return trim(substr($svg, strpos($svg, '<svg')));
    }
}
