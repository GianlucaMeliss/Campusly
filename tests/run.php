<?php
declare(strict_types=1);

date_default_timezone_set('UTC');

define('BASEPATH', dirname(__DIR__));
define('BASE_PATH', '');

spl_autoload_register(function (string $class): void {
    $prefix = 'App\\';
    $baseDir = BASEPATH . '/app/';
    if (strncmp($prefix, $class, strlen($prefix)) !== 0) {
        return;
    }
    $relativeClass = substr($class, strlen($prefix));
    $file = $baseDir . str_replace('\\', '/', $relativeClass) . '.php';
    if (file_exists($file)) {
        require $file;
    }
});

$passed = 0;
$failed = 0;

function assertTrue(bool $cond, string $label): void
{
    global $passed, $failed;
    if ($cond) {
        $passed++;
    } else {
        $failed++;
        fwrite(STDERR, "FAIL: {$label}\n");
    }
}

function assertSame($expected, $actual, string $label): void
{
    assertTrue($expected === $actual, sprintf('%s (expected %s, got %s)', $label, var_export($expected, true), var_export($actual, true)));
}

// 1. CinecaAdapter
$cineca = new \App\Adapters\CinecaAdapter();
$reqCineca = $cineca->buildRequest('2026-10-12T00:00:00Z', '2026-10-18T23:59:59Z', [
    'linkCalendarioId' => 'ABC123',
    'clienteId'        => 'CLI456',
]);
assertSame('POST', $reqCineca['method'], 'Cineca buildRequest method');
$parsedCineca = $cineca->parseResponse((string)file_get_contents(__DIR__ . '/fixtures/cineca/sample.json'), 200);
assertSame(1, count($parsedCineca), 'Cineca parseResponse count');
assertSame('ANALISI MATEMATICA', $parsedCineca[0]['nome'], 'Cineca nome');
assertSame('C', $parsedCineca[0]['stato'], 'Cineca stato');

// 2. StataleAdapter (inclusa conversione Europe/Rome -> UTC con Z in ora legale e solare)
$statale = new \App\Adapters\StataleAdapter();
$parsedStatale = $statale->parseResponse((string)file_get_contents(__DIR__ . '/fixtures/statale/sample.json'), 200);
assertSame(1, count($parsedStatale), 'Statale parseResponse count');
assertSame('DIRITTO PRIVATO', $parsedStatale[0]['nome'], 'Statale nome');
assertSame('2026-10-12T08:30:00.000Z', $parsedStatale[0]['dataInizio'], 'Statale dataInizio UTC CEST (+02:00)');
assertSame('2026-10-12T10:30:00.000Z', $parsedStatale[0]['dataFine'], 'Statale dataFine UTC CEST (+02:00)');
assertSame('Aula 201', $parsedStatale[0]['risorse'][0]['aula']['descrizione'], 'Statale aula');
assertSame('Festa del Perdono', $parsedStatale[0]['risorse'][0]['aula']['edificio']['descrizione'], 'Statale edificio');
assertSame('C', $parsedStatale[0]['stato'], 'Statale stato confermato');

$winterStataleBody = (string)json_encode([
    'celle' => [[
        'data'              => '15/01/2026',
        'ora_inizio'        => '09:00',
        'ora_fine'          => '11:00',
        'nome_insegnamento' => 'ALGORITMI',
        'aula'              => 'Aula 1 [Settore Didattico]',
        'docente'           => 'Verdi',
        'tipo'              => 'Lezione',
        'percorso_didattico'=> '',
        'Annullato'         => '0',
    ]],
]);
$parsedStataleWinter = $statale->parseResponse($winterStataleBody, 200);
assertSame('2026-01-15T08:00:00.000Z', $parsedStataleWinter[0]['dataInizio'], 'Statale dataInizio UTC CET (+01:00)');
assertSame('2026-01-15T10:00:00.000Z', $parsedStataleWinter[0]['dataFine'], 'Statale dataFine UTC CET (+01:00)');

$reqStatale = $statale->buildRequest('2026-10-11T22:00:00.000Z', '2026-10-18T21:59:59.999Z', [
    'corso' => 'F1X',
    'anno2' => '99999|1',
    'anno'  => '2026',
]);
assertTrue(str_contains($reqStatale['url'], 'date=12-10-2026'), 'Statale buildRequest converte mezzanotte Rome in data corretta');

// 3. BicoccaAdapter (eredita conversione Europe/Rome -> UTC)
$bicocca = new \App\Adapters\BicoccaAdapter();
$parsedBicocca = $bicocca->parseResponse((string)file_get_contents(__DIR__ . '/fixtures/bicocca/sample.json'), 200);
assertSame('A', $parsedBicocca[0]['stato'], 'Bicocca stato annullato');
assertSame('U6-01', $parsedBicocca[0]['risorse'][0]['aula']['descrizione'], 'Bicocca aula');
assertSame('2026-10-13T12:00:00.000Z', $parsedBicocca[0]['dataInizio'], 'Bicocca dataInizio UTC CEST (+02:00)');
assertSame('2026-10-13T14:00:00.000Z', $parsedBicocca[0]['dataFine'], 'Bicocca dataFine UTC CEST (+02:00)');

// 4. UsiAdapter (incluso formato UTC con Z e test errore su HTTP != 200)
$usi = new \App\Adapters\UsiAdapter();
$parsedUsi = $usi->parseResponse(
    (string)file_get_contents(__DIR__ . '/fixtures/usi/sample.json'),
    200,
    '2026-10-12T00:00:00Z',
    '2026-10-18T23:59:59Z'
);
assertSame(1, count($parsedUsi), 'USI parseResponse count');
assertSame('Architettura dei Calcolatori', $parsedUsi[0]['nome'], 'USI nome');
assertSame('2026-10-14T07:30:00.000Z', $parsedUsi[0]['dataInizio'], 'USI dataInizio UTC con Z (+02:00)');
assertSame('2026-10-14T09:15:00.000Z', $parsedUsi[0]['dataFine'], 'USI dataFine UTC con Z (+02:00)');
assertSame('Neri M.', $parsedUsi[0]['risorse'][0]['docente']['cognome'], 'USI docente');

$usiWinterBody = (string)json_encode([
    'data' => [[
        'start'  => '2026-01-15T10:00:00+01:00',
        'end'    => '2026-01-15T12:00:00+01:00',
        'course' => ['name_it' => 'Sistemi Operativi'],
        'place'  => ['office' => 'A21', 'building' => ['name_it' => 'Campus Est']],
    ]],
]);
$parsedUsiWinter = $usi->parseResponse($usiWinterBody, 200, '2026-01-12T00:00:00Z', '2026-01-18T23:59:59Z');
assertSame('2026-01-15T09:00:00.000Z', $parsedUsiWinter[0]['dataInizio'], 'USI dataInizio UTC CET (+01:00)');
assertSame('2026-01-15T11:00:00.000Z', $parsedUsiWinter[0]['dataFine'], 'USI dataFine UTC CET (+01:00)');

$usiErrorThrown = false;
try {
    $usi->parseResponse('Server Error', 500);
} catch (\Throwable) {
    $usiErrorThrown = true;
}
assertTrue($usiErrorThrown, 'USI lancia eccezione su HTTP 500');

// 5. ScheduleService: cacheKey e validateDateRange
$service = new \App\Services\ScheduleService();
$courses = [['external_course_id' => '{"corso":"INF"}']];
$key1 = $service->cacheKey('2026-10-12T00:00:00Z', '2026-10-18T23:59:59Z', $courses);
$key2 = $service->cacheKey('2026-10-12T00:00:00Z', '2026-10-25T23:59:59Z', $courses);
assertTrue($key1 !== $key2, 'ScheduleService cacheKey distingue fine diversa');

$invalidRangeThrown = false;
try {
    $service->validateDateRange('2026-10-20T00:00:00Z', '2026-10-10T00:00:00Z');
} catch (\InvalidArgumentException) {
    $invalidRangeThrown = true;
}
assertTrue($invalidRangeThrown, 'validateDateRange rifiuta fine precedente a inizio');

$tooLongRangeThrown = false;
try {
    $service->validateDateRange('2026-01-01T00:00:00Z', '2026-03-01T00:00:00Z');
} catch (\InvalidArgumentException) {
    $tooLongRangeThrown = true;
}
assertTrue($tooLongRangeThrown, 'validateDateRange rifiuta intervallo oltre 35 giorni');

// 6. GroupModel::generateInviteCode
$invite = \App\Models\GroupModel::generateInviteCode();
assertSame(12, strlen($invite), 'Lunghezza codice invito 12');
assertSame(1, preg_match('/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/', $invite), 'Alfabeto codice invito');

// 7. Http::anonymizeIp
assertSame('192.168.1.0', \App\Core\Http::anonymizeIp('192.168.1.123'), 'Anonimizzazione IPv4');
assertSame('2001:db8:85a3::', \App\Core\Http::anonymizeIp('2001:db8:85a3::8a2e:370:7334'), 'Anonimizzazione IPv6');

// 8. GroupApiController::isCourseHidden (matching esatto normalizzato)
assertTrue(
    \App\Controllers\GroupApiController::isCourseHidden(' analisi matematica ', ['ANALISI MATEMATICA']),
    'isCourseHidden matcha esatto trim+upper'
);
assertTrue(
    !\App\Controllers\GroupApiController::isCourseHidden('ANALISI MATEMATICA 2', ['ANALISI MATEMATICA']),
    'isCourseHidden non matcha prefissi o sottostringhe'
);
assertTrue(
    \App\Controllers\GroupApiController::isCourseHidden('elettricità', ['ELETTRICITÀ']),
    'isCourseHidden supporta accenti UTF-8'
);

// 9. AppVersion::current memoization
$v1 = \App\Core\AppVersion::current();
$v2 = \App\Core\AppVersion::current();
assertSame(12, strlen($v1), 'AppVersion lunghezza 12');
assertSame($v1, $v2, 'AppVersion memoizzato restituisce valore identico');

// 10. Metodi batch Model (HiddenCourseModel, UserModel, PersonalEventModel) su PDO SQLite in-memory
if (in_array('sqlite', \PDO::getAvailableDrivers(), true)) {
    $pdo = new \PDO('sqlite::memory:');
    $pdo->setAttribute(\PDO::ATTR_ERRMODE, \PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(\PDO::ATTR_DEFAULT_FETCH_MODE, \PDO::FETCH_ASSOC);

    $pdo->exec("
        CREATE TABLE universities (id INTEGER PRIMARY KEY, name TEXT, adapter_class TEXT);
        CREATE TABLE courses (id INTEGER PRIMARY KEY, university_id INTEGER, name TEXT);
        CREATE TABLE course_curriculums (id INTEGER PRIMARY KEY, course_id INTEGER, campus_location TEXT, year INTEGER, api_config TEXT);
        CREATE TABLE user_academic_profiles (id INTEGER PRIMARY KEY, user_id INTEGER, course_id INTEGER, curriculum_id INTEGER, is_primary INTEGER);
        CREATE TABLE hidden_courses (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, course_name TEXT);
        CREATE TABLE personal_events (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, title TEXT, start_time TEXT, end_time TEXT, location TEXT);
    ");

    $pdo->exec("
        INSERT INTO universities (id, name, adapter_class) VALUES (1, 'Statale', 'App\\Adapters\\StataleAdapter');
        INSERT INTO courses (id, university_id, name) VALUES (10, 1, 'Informatica'), (11, 1, 'Fisica');
        INSERT INTO course_curriculums (id, course_id, campus_location, year, api_config) VALUES
            (100, 10, 'Milano', 1, '{\"corso\":\"INF\",\"anno2\":\"1\"}'),
            (101, 11, 'Milano', 2, '{\"corso\":\"FIS\",\"anno2\":\"2\"}');
        INSERT INTO user_academic_profiles (id, user_id, course_id, curriculum_id, is_primary) VALUES
            (1, 1, 11, 101, 0),
            (2, 1, 10, 100, 1),
            (3, 2, 10, 100, 1);
        INSERT INTO hidden_courses (user_id, course_name) VALUES
            (1, 'ANALISI 1'),
            (1, 'FISICA'),
            (2, 'DIRITTO');
        INSERT INTO personal_events (user_id, title, start_time, end_time, location) VALUES
            (1, 'Studio', '2026-10-13 10:00:00', '2026-10-13 12:00:00', 'Biblioteca'),
            (1, 'Fuori Range', '2026-11-01 10:00:00', '2026-11-01 12:00:00', 'Casa'),
            (2, 'Pranzo', '2026-10-14 11:00:00', '2026-10-14 12:00:00', 'Mensa');
    ");

    $hiddenModel = new \App\Models\HiddenCourseModel($pdo);
    $hiddenBatch = $hiddenModel->getHiddenCoursesForUsers([1, 2, 3, 1]);
    assertSame(['ANALISI 1', 'FISICA'], $hiddenBatch[1], 'HiddenCourseModel batch user 1');
    assertSame(['DIRITTO'], $hiddenBatch[2], 'HiddenCourseModel batch user 2');
    assertSame([], $hiddenBatch[3], 'HiddenCourseModel batch user senza corsi nascosti');
    assertSame([], $hiddenModel->getHiddenCoursesForUsers([]), 'HiddenCourseModel batch lista vuota');

    $userModel = new \App\Models\UserModel($pdo);
    $coursesBatch = $userModel->getUserCoursesForUsers([1, 2, 3]);
    assertSame(2, count($coursesBatch[1]), 'UserModel batch user 1 count');
    assertSame('Informatica', $coursesBatch[1][0]['course_name'], 'UserModel batch rispetta is_primary DESC');
    assertSame('Fisica', $coursesBatch[1][1]['course_name'], 'UserModel batch secondo corso');
    assertTrue(!array_key_exists('user_id', $coursesBatch[1][0]), 'UserModel batch non espone user_id nel payload');
    assertSame(1, count($coursesBatch[2]), 'UserModel batch user 2 count');
    assertSame([], $coursesBatch[3], 'UserModel batch user senza corsi');

    $personalModel = new \App\Models\PersonalEventModel($pdo);
    $eventsBatch = $personalModel->getUserEventsForUsers([1, 2, 3], '2026-10-12T00:00:00Z', '2026-10-18T23:59:59Z');
    assertSame(1, count($eventsBatch[1]), 'PersonalEventModel batch user 1 filtra range');
    assertSame('Studio', $eventsBatch[1][0]['title'], 'PersonalEventModel batch user 1 titolo');
    assertSame(1, count($eventsBatch[2]), 'PersonalEventModel batch user 2 count');
    assertSame('Pranzo', $eventsBatch[2][0]['title'], 'PersonalEventModel batch user 2 titolo');
    assertSame([], $eventsBatch[3], 'PersonalEventModel batch user senza eventi');
    assertTrue(!array_key_exists('user_id', $eventsBatch[1][0]), 'PersonalEventModel batch non espone user_id nel payload');

    $invalidBatchRange = false;
    try {
        $personalModel->getUserEventsForUsers([1], '2026-10-20T00:00:00Z', '2026-10-10T00:00:00Z');
    } catch (\InvalidArgumentException) {
        $invalidBatchRange = true;
    }
    assertTrue($invalidBatchRange, 'PersonalEventModel batch rifiuta intervallo invalido');
}

echo "OK - Test superati: {$passed} | Falliti: {$failed}\n";
exit($failed > 0 ? 1 : 0);
