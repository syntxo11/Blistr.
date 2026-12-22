const rows = {
  log: ['Log', 'Записати', 'Zapisz', 'Erfassen', 'Enregistrer', 'Registrar', 'Registra'],
  other: [
    'Updated in another tab. Reload to continue.',
    'Записи змінено в іншій вкладці. Онови сторінку.',
    'Dane zmienione w innej karcie. Odśwież stronę.',
    'Andere Registerkarte aktiv. Bitte neu laden.',
    'Mise à jour dans un autre onglet. Rechargez.',
    'Cambios en otra pestaña. Recarga.',
    'Dati modificati in un’altra scheda. Ricarica.',
  ],
  refresh: ['Reload', 'Оновити', 'Odśwież', 'Neu laden', 'Recharger', 'Recargar', 'Ricarica'],
  local: [
    'Local data is not encrypted. Password protection applies to backups only.',
    'Локальні дані не зашифровані. Пароль захищає лише резервну копію.',
    'Dane lokalne nie są zaszyfrowane. Hasło chroni tylko kopie zapasowe.',
    'Lokale Daten sind unverschlüsselt. Nur Backups sind passwortgeschützt.',
    'Les données locales sont en clair. Seules les sauvegardes sont protégées.',
    'Los datos locales no están cifrados. Solo se protegen las copias.',
    'Dati locali non cifrati. Solo i backup sono protetti.',
  ],
  readFail: [
    'Could not read local data. Saving is paused.',
    'Не вдалося прочитати дані. Збереження призупинено.',
    'Nie można odczytać danych. Zapis wstrzymany.',
    'Lesefehler. Speichern pausiert.',
    'Lecture impossible. Enregistrement suspendu.',
    'Error de lectura. Guardado en pausa.',
    'Errore di lettura. Salvataggio sospeso.',
  ],
};
export function message(key, lang) {
  return rows[key]?.[['en', 'uk', 'pl', 'de', 'fr', 'es', 'it'].indexOf(lang)] ?? rows[key]?.[0] ?? key;
}
