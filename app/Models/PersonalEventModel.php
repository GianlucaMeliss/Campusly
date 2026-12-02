<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Model;
use InvalidArgumentException;

class PersonalEventModel extends Model
{
    public function getUserEvents(int $userId, string $from, string $to): array
    {
        $fromTs = strtotime($from);
        $toTs = strtotime($to);

        if ($fromTs === false || $toTs === false || $toTs < $fromTs) {
            throw new InvalidArgumentException('Intervallo di date non valido.');
        }

        $stmt = $this->db->prepare("
            SELECT id, title, start_time, end_time, location 
            FROM personal_events 
            WHERE user_id = :user_id 
              AND start_time < :to 
              AND end_time > :from 
            ORDER BY start_time ASC
        ");
        $stmt->execute([
            'user_id' => $userId,
            'from'    => gmdate('Y-m-d H:i:s', $fromTs),
            'to'      => gmdate('Y-m-d H:i:s', $toTs),
        ]);
        return $stmt->fetchAll() ?: [];
    }

    /**
     * Carica in batch gli eventi personali nel range richiesto per un elenco di utenti.
     *
     * @param array<int, int|string> $userIds
     * @return array<int, array<int, array<string, mixed>>>
     */
    public function getUserEventsForUsers(array $userIds, string $from, string $to): array
    {
        $fromTs = strtotime($from);
        $toTs = strtotime($to);

        if ($fromTs === false || $toTs === false || $toTs < $fromTs) {
            throw new InvalidArgumentException('Intervallo di date non valido.');
        }

        $ids = array_values(array_unique(array_filter(
            array_map('intval', $userIds),
            static fn (int $id): bool => $id > 0
        )));

        if (empty($ids)) {
            return [];
        }

        $grouped = [];
        foreach ($ids as $id) {
            $grouped[$id] = [];
        }

        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $this->db->prepare("
            SELECT user_id, id, title, start_time, end_time, location
            FROM personal_events
            WHERE user_id IN ($placeholders)
              AND start_time < ?
              AND end_time > ?
            ORDER BY user_id ASC, start_time ASC
        ");

        $params = array_merge($ids, [
            gmdate('Y-m-d H:i:s', $toTs),
            gmdate('Y-m-d H:i:s', $fromTs),
        ]);
        $stmt->execute($params);

        while ($row = $stmt->fetch(\PDO::FETCH_ASSOC)) {
            $uid = (int)$row['user_id'];
            unset($row['user_id']);
            $grouped[$uid][] = $row;
        }

        return $grouped;
    }

    public function createEvent(int $userId, array $data): int
    {
        $stmt = $this->db->prepare("
            INSERT INTO personal_events (user_id, title, start_time, end_time, location) 
            VALUES (:user_id, :title, :start_time, :end_time, :location)
        ");

        $stmt->execute([
            'user_id'    => $userId,
            'title'      => $data['title'],
            'start_time' => $data['start_time'],
            'end_time'   => $data['end_time'],
            'location'   => $data['location'] ?? 'Non specificato'
        ]);

        return (int)$this->db->lastInsertId();
    }

    public function deleteEvent(int $userId, int $eventId): bool
    {
        $stmt = $this->db->prepare("DELETE FROM personal_events WHERE id = :id AND user_id = :user_id");
        return $stmt->execute([
            'id'      => $eventId,
            'user_id' => $userId
        ]);
    }
}
