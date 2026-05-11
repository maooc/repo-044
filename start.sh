#!/bin/bash

set -e

echo "[Startup] 执行数据库迁移..."
npx prisma migrate deploy

echo "[Startup] 启动服务..."
exec npm start
