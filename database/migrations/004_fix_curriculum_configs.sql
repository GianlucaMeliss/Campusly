-- =========================================================
-- Migrazione 004: Correzione configurazioni curriculum e corsi
-- (Dati Campusly - idempotente, non tocca dati utente)
-- =========================================================

START TRANSACTION;

-- 1. Ripristina clienteId Insubria e linkCalendarioId corretti su Informatica (id 18, 19, 20)
UPDATE `course_curriculums`
SET `api_config` = JSON_OBJECT(
    'clienteId', '59f05192a635f443422fe8fd',
    'linkCalendarioId', JSON_UNQUOTE(JSON_EXTRACT(`api_config`, '$.clienteId'))
)
WHERE `id` IN (18, 19, 20)
  AND JSON_UNQUOTE(JSON_EXTRACT(`api_config`, '$.clienteId')) <> '59f05192a635f443422fe8fd';

-- 2. Rimuove corso duplicato/errato "Scienze Economiche" sotto Statale (id=11 -> cascade curriculum id=38)
--    solo se non ha profili utente associati
DELETE FROM `courses`
WHERE `id` = 11
  AND `university_id` = 2
  AND `name` = 'Scienze Economiche'
  AND NOT EXISTS (
      SELECT 1 FROM `user_academic_profiles` WHERE `course_id` = 11
  );

-- 3. Corregge refuso nel nome del corso Bicocca (id=13)
UPDATE `courses`
SET `name` = 'Economia, Analisi dei dati e Management'
WHERE `id` = 13
  AND `name` = 'Economia, Analisi dei dati e Managment';

-- 4. Uniforma universities.adapter_class rimuovendo eventuali backslash iniziali
UPDATE `universities`
SET `adapter_class` = TRIM(LEADING '\\' FROM `adapter_class`)
WHERE LEFT(`adapter_class`, 1) = '\\';

COMMIT;
