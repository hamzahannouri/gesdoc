<?php

namespace App\Services;

use RuntimeException;

/**
 * RG-DO-02: antivirus check at upload, through a ClamAV daemon (clamd INSTREAM).
 * Without GESDOC_CLAMAV_HOST the file is accepted and marked "not_scanned".
 */
class FileScanner
{
    /** @return 'clean'|'not_scanned' */
    public function scan(string $contents): string
    {
        $host = config('gesdoc.clamav.host');
        if (! $host) {
            return 'not_scanned';
        }

        $socket = @fsockopen($host, (int) config('gesdoc.clamav.port', 3310), $errno, $error, 5);
        if (! $socket) {
            throw new RuntimeException(__('Antivirus injoignable, réessayez dans un instant.'));
        }
        stream_set_timeout($socket, 30);
        fwrite($socket, "zINSTREAM\0");
        foreach (str_split($contents, 8192) as $chunk) {
            fwrite($socket, pack('N', strlen($chunk)).$chunk);
        }
        fwrite($socket, pack('N', 0));
        $reply = trim((string) fgets($socket), "\0\n ");
        fclose($socket);

        if (str_ends_with($reply, 'OK')) {
            return 'clean';
        }
        if (str_contains($reply, 'FOUND')) {
            throw new VirusFoundException(__('Ce fichier contient un virus et a été refusé.'));
        }
        throw new RuntimeException(__('Antivirus injoignable, réessayez dans un instant.'));
    }
}
