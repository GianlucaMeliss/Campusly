<?php
declare(strict_types=1);

namespace App\Adapters;

use DateTimeImmutable;
use DateTimeZone;
use Exception;
use Throwable;

class StataleAdapter implements UniversityAdapterInterface
{
    protected const API_URL = 'https://orari.unimi.it/PortaleStudenti/grid_call.php';
    protected const UNI_LABEL = 'Statale';
    private const SOURCE_TIMEZONE = 'Europe/Rome';

    public function buildRequest(string $startDate, string $endDate, array $courseConfig): array
    {
        $corso = $courseConfig['corso'] ?? '';
        $anno2 = $courseConfig['anno2'] ?? '';
        $annoAccademico = $courseConfig['anno'] ?? gmdate('Y');

        if (empty($corso) || empty($anno2)) {
            throw new Exception("Configurazione corso " . static::UNI_LABEL . " mancante.");
        }

        $dataInizioTs = strtotime($startDate);
        $romeTz = new DateTimeZone(self::SOURCE_TIMEZONE);
        $dtStart = (new DateTimeImmutable('@' . ($dataInizioTs !== false ? $dataInizioTs : time())))
            ->setTimezone($romeTz);
        $dataEasyStaff = $dtStart->format('d-m-Y');

        $queryData = http_build_query([
            'view'       => 'easycourse',
            'form-type'  => 'corso',
            'include'    => 'corso',
            'anno'       => $annoAccademico,
            'corso'      => $corso,
            'anno2[]'    => $anno2,
            'date'       => $dataEasyStaff,
            '_lang'      => 'it',
            'all_events' => '0',
        ]);

        return [
            'url'     => static::API_URL . '?' . $queryData,
            'method'  => 'GET',
            'headers' => [
                'Accept: application/json, text/javascript, */*; q=0.01',
                'X-Requested-With: XMLHttpRequest',
            ],
        ];
    }

    private static function parseRomeDateTimeToUtc(
        string $dateRaw,
        string $timeRaw,
        DateTimeZone $sourceTz,
        DateTimeZone $utcTz
    ): ?string {
        $dateClean = str_replace('/', '-', trim($dateRaw));
        $timeClean = trim($timeRaw);
        $combined = $dateClean . ' ' . $timeClean;

        $formats = [
            '!j-n-Y G:i:s',
            '!j-n-Y G:i',
            '!Y-n-j G:i:s',
            '!Y-n-j G:i',
        ];

        $dt = null;
        foreach ($formats as $format) {
            $parsed = DateTimeImmutable::createFromFormat($format, $combined, $sourceTz);
            if ($parsed !== false) {
                $errors = DateTimeImmutable::getLastErrors();
                if ($errors === false || ($errors['warning_count'] === 0 && $errors['error_count'] === 0)) {
                    $dt = $parsed;
                    break;
                }
            }
        }

        if ($dt === null) {
            try {
                $dt = new DateTimeImmutable($combined, $sourceTz);
            } catch (Throwable) {
                return null;
            }
        }

        return $dt->setTimezone($utcTz)->format('Y-m-d\TH:i:s.000\Z');
    }

    public function parseResponse(string $body, int $httpCode, string $startDate = '', string $endDate = ''): array
    {
        if ($httpCode !== 200) {
            throw new Exception("Errore API " . static::UNI_LABEL . ": HTTP " . $httpCode);
        }

        $data = json_decode($body, true);
        $eventiOriginali = (is_array($data) && isset($data['celle']) && is_array($data['celle'])) ? $data['celle'] : [];
        $eventiNormalizzati = [];

        $romeTz = new DateTimeZone(self::SOURCE_TIMEZONE);
        $utcTz = new DateTimeZone('UTC');

        foreach ($eventiOriginali as $evento) {
            if (empty($evento['data']) || empty($evento['ora_inizio']) || empty($evento['ora_fine'])) {
                continue;
            }

            $isoStart = self::parseRomeDateTimeToUtc((string)$evento['data'], (string)$evento['ora_inizio'], $romeTz, $utcTz);
            $isoEnd = self::parseRomeDateTimeToUtc((string)$evento['data'], (string)$evento['ora_fine'], $romeTz, $utcTz);
            if ($isoStart === null || $isoEnd === null) {
                continue;
            }

            $rawAula = (string)($evento['aula'] ?? 'Aula non assegnata');
            $descrizioneAula = $rawAula;
            $edificioAula = '';

            if (preg_match('/^(.*?)\[(.*?)\]$/', trim($rawAula), $matches)) {
                $descrizioneAula = trim($matches[1]);
                $edificioAula = trim($matches[2]);
            }

            $stato = (isset($evento['Annullato']) && (string)$evento['Annullato'] === '1') ? 'A' : 'C';

            $eventiNormalizzati[] = [
                'idPersonale'      => null,
                'nome'             => $evento['nome_insegnamento'] ?? 'Lezione',
                'dataInizio'       => $isoStart,
                'dataFine'         => $isoEnd,
                'stato'            => $stato,
                'tipoAbbreviazione'=> $evento['tipo'] ?? 'Lezione',
                'dettagliDidattici'=> [
                    [
                        'partizione' => [
                            'descrizione' => $evento['percorso_didattico'] ?? '',
                        ],
                    ],
                ],
                'risorse'          => [
                    [
                        'aula' => [
                            'descrizione' => $descrizioneAula,
                            'edificio'    => [
                                'descrizione' => $edificioAula,
                            ],
                        ],
                        'docente' => [
                            'cognome' => $evento['docente'] ?? 'Non assegnato',
                        ],
                    ],
                ],
                'isPersonale'      => false,
            ];
        }

        return $eventiNormalizzati;
    }

    public function getSchedule(string $startDate, string $endDate, array $courseConfig): array
    {
        $request = $this->buildRequest($startDate, $endDate, $courseConfig);
        $res = HttpClient::send($request);
        return $this->parseResponse($res['body'], $res['http_code'], $startDate, $endDate);
    }
}
