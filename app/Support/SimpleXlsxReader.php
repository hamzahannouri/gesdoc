<?php

namespace App\Support;

use RuntimeException;
use SimpleXMLElement;
use ZipArchive;

/**
 * SP-02: reads the first sheet of an Excel (.xlsx) file as rows of text.
 * Enough for a patient list: shared and inline strings, numbers, dates kept as Excel serials.
 */
class SimpleXlsxReader
{
    /** @return list<list<string>> */
    public static function read(string $path, int $maxRows = 10001): array
    {
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            throw new RuntimeException('Not an xlsx file.');
        }
        try {
            $strings = [];
            if (($xml = $zip->getFromName('xl/sharedStrings.xml')) !== false) {
                foreach (self::xml($xml)->si as $si) {
                    $strings[] = self::text($si);
                }
            }
            $sheetPath = self::firstSheet($zip);
            $xml = $zip->getFromName($sheetPath);
            if ($xml === false) {
                throw new RuntimeException('No sheet.');
            }
            $rows = [];
            foreach (self::xml($xml)->sheetData->row as $row) {
                $cells = [];
                foreach ($row->c as $c) {
                    $col = self::column((string) $c['r']) ?? count($cells);
                    $type = (string) $c['t'];
                    $value = match ($type) {
                        's' => $strings[(int) $c->v] ?? '',
                        'inlineStr' => self::text($c->is),
                        'b' => ((string) $c->v) === '1' ? '1' : '0',
                        default => (string) $c->v,
                    };
                    while (count($cells) < $col) {
                        $cells[] = '';
                    }
                    $cells[$col] = trim($value);
                }
                $rows[] = array_values($cells);
                if (count($rows) >= $maxRows) {
                    break;
                }
            }

            return $rows;
        } finally {
            $zip->close();
        }
    }

    private static function xml(string $xml): SimpleXMLElement
    {
        $doc = simplexml_load_string($xml, SimpleXMLElement::class, LIBXML_NONET | LIBXML_COMPACT);
        if ($doc === false) {
            throw new RuntimeException('Invalid xlsx content.');
        }

        return $doc;
    }

    private static function text(?SimpleXMLElement $node): string
    {
        if ($node === null) {
            return '';
        }
        if (isset($node->t)) {
            return (string) $node->t;
        }
        $out = '';
        foreach ($node->r as $run) {
            $out .= (string) $run->t;
        }

        return $out;
    }

    private static function firstSheet(ZipArchive $zip): string
    {
        $rels = $zip->getFromName('xl/_rels/workbook.xml.rels');
        $book = $zip->getFromName('xl/workbook.xml');
        if ($rels !== false && $book !== false) {
            $bookXml = self::xml($book);
            $sheet = $bookXml->sheets->sheet[0] ?? null;
            $rid = $sheet ? (string) $sheet->attributes('http://schemas.openxmlformats.org/officeDocument/2006/relationships')['id'] : null;
            foreach (self::xml($rels)->Relationship as $rel) {
                if ((string) $rel['Id'] === $rid) {
                    $target = ltrim((string) $rel['Target'], '/');

                    return str_starts_with($target, 'xl/') ? $target : 'xl/'.$target;
                }
            }
        }

        return 'xl/worksheets/sheet1.xml';
    }

    private static function column(string $ref): ?int
    {
        if (! preg_match('/^([A-Z]+)\d+$/', $ref, $m)) {
            return null;
        }
        $n = 0;
        foreach (str_split($m[1]) as $ch) {
            $n = $n * 26 + (ord($ch) - 64);
        }

        return $n - 1;
    }
}
