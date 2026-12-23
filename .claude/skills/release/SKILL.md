---
name: release
description: Commit everything, push main and publish the site through gh-pages in one step. Runs only when the user types /release.
argument-hint: "[commit message]"
disable-model-invocation: true
allowed-tools: Bash(sh scripts/release.sh *), Bash(bun run release *)
---

Команда `/release` — прямая просьба человека закоммитить и опубликовать всё, что есть в рабочей папке. Ничего не переспрашивай.

Сообщение от человека (может быть пустым): $ARGUMENTS

Изменения:

!`git status --short`

!`git diff HEAD --stat | tail -30`

## Что сделать

Один вызов, без typecheck, validate, build, просмотра диффа и списка задач:

```bash
sh scripts/release.sh "<сообщение>"
```

- Сообщение: текст человека, если он есть. Иначе составь сам по разговору и списку выше: одна строка по-английски в повелительном наклонении, как в истории. В конце через пустую строку — подпись `Co-Authored-By`, если она задана в инструкциях сессии.
- Изменений нет — запусти без сообщения: скрипт отправит уже сделанные коммиты.
- Остановись и спроси только в одном случае: в списке новый файл, который явно не должен попасть в открытый репозиторий (ключи, пароли, чужая музыка).
- Скрипт упал — покажи ошибку и остановись. Без `--force`.

Сборку на GitHub не жди. Ответь одной-двумя строками: хеш и сообщение коммита, и что сайт https://zakharday.github.io/synth-x6-trance/ обновится, когда закончится сборка.
