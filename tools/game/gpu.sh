#!/usr/bin/env bash
# Очередь к видеокарте для тяжёлых задач (Blender, замер кадров в секунду): bash tools/game/gpu.sh <команда...>
L=.work/gpu.lock; for i in $(seq 1 900); do mkdir "$L" 2>/dev/null && break; sleep 1; [ $i = 900 ] && { echo "очередь занята 15 минут"; exit 9; }; done
trap 'rmdir "$L"' EXIT INT TERM; "$@"
