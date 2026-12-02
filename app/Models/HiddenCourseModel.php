<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Model;
use App\Core\Str;

class HiddenCourseModel extends Model
{
    public function getHiddenCourses(int $userId): array
    {
        $stmt = $this->db->prepare("SELECT course_name FROM hidden_courses WHERE user_id = :user_id");
        $stmt->execute(['user_id' => $userId]);
        
        // Restituiamo un array semplice (piatto) di stringhe: ['MATEMATICA', 'FISICA']
        return $stmt->fetchAll(\PDO::FETCH_COLUMN) ?: [];
    }

    /**
     * Carica in batch le materie nascoste per un elenco di utenti.
     *
     * @param array<int, int|string> $userIds
     * @return array<int, array<int, string>>
     */
    public function getHiddenCoursesForUsers(array $userIds): array
    {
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
            SELECT user_id, course_name
            FROM hidden_courses
            WHERE user_id IN ($placeholders)
        ");
        $stmt->execute($ids);

        while ($row = $stmt->fetch(\PDO::FETCH_ASSOC)) {
            $uid = (int)$row['user_id'];
            $grouped[$uid][] = (string)$row['course_name'];
        }

        return $grouped;
    }

    public function toggleCourse(int $userId, string $courseName): array
    {
        $courseName = Str::normalizeCourseName($courseName);

        // Controlla se il corso è già nascosto
        $stmt = $this->db->prepare("SELECT id FROM hidden_courses WHERE user_id = :user_id AND course_name = :course_name");
        $stmt->execute(['user_id' => $userId, 'course_name' => $courseName]);
        $exists = $stmt->fetch();

        if ($exists) {
            // Se esiste, lo rimuoviamo (lo rendiamo di nuovo visibile)
            $delStmt = $this->db->prepare("DELETE FROM hidden_courses WHERE id = :id");
            $delStmt->execute(['id' => $exists['id']]);
            return ['status' => 'success', 'action' => 'unhidden'];
        } else {
            // Se non esiste, lo nascondiamo
            $insStmt = $this->db->prepare("INSERT INTO hidden_courses (user_id, course_name) VALUES (:user_id, :course_name)");
            $insStmt->execute(['user_id' => $userId, 'course_name' => $courseName]);
            return ['status' => 'success', 'action' => 'hidden'];
        }
    }
}