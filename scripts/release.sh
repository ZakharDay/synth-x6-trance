#!/bin/sh
# Коммит всего, main и gh-pages на GitHub одним пушем (сайт соберёт Actions).
# Запуск: bun run release "Commit message"
# gh-pages всегда догоняет main (fast-forward), поэтому ветки не переключаем.
set -e
cd "$(git rev-parse --show-toplevel)"

[ "$(git branch --show-current)" = main ] || { echo "Релиз делается из main"; exit 1; }

if [ -n "$(git status --porcelain)" ]; then
  [ -n "$1" ] || { echo "Нужно сообщение коммита"; exit 1; }
  git add -A
  git commit -q -m "$1"
fi

git push -q --atomic origin main main:gh-pages
git fetch -q . main:gh-pages
git log --oneline -1
