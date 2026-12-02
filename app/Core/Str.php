<?php
declare(strict_types=1);

namespace App\Core;

final class Str
{
    /** Tronca a $max caratteri (usa mbstring se disponibile, altrimenti byte). */
    public static function cut(string $value, int $max): string
    {
        return function_exists('mb_substr') ? mb_substr($value, 0, $max) : substr($value, 0, $max);
    }

    /** Converte in maiuscolo in modo UTF-8 safe. */
    public static function upper(string $value): string
    {
        return function_exists('mb_strtoupper') ? mb_strtoupper($value, 'UTF-8') : strtoupper($value);
    }

    /** Normalizza un nome corso per confronti esatti coerenti tra backend e frontend. */
    public static function normalizeCourseName(string $value): string
    {
        return self::upper(trim($value));
    }
}
