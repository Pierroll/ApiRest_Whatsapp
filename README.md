Instalación completa
0) Requisitos del sistema

Node.js 20+

npm (viene con Node) o pnpm

PM2 (producción)

Chrome/Chromium (Puppeteer usa Chromium si no hay Chrome)

Ubuntu/Debian (recomendado para server)
# Actualiza índices
sudo apt-get update

# Dependencias de Chrome/Chromium para Puppeteer (headless)
sudo apt-get install -y \
  ca-certificates fonts-liberation libasound2 libatk-bridge2.0-0 \
  libatk1.0-0 libatspi2.0-0 libdrm2 libgbm1 libgtk-3-0 \
  libnss3 libx11-6 libx11-xcb1 libxcb1 libxcomposite1 \
  libxcursor1 libxdamage1 libxext6 libxfixes3 libxi6 \
  libxrandr2 libxrender1 libxss1 xdg-utils

# (Opcional) NVM para instalar Node 20 LTS
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
export NVM_DIR="$HOME/.nvm" && . "$NVM_DIR/nvm.sh"
nvm install --lts
node -v  # verifica que sea 20+

macOS
# Instala Homebrew si no lo tienes: https://brew.sh
brew install node
node -v  # 20+

# (opcional) Chrome
brew install --cask google-chrome

Windows
# Instala Node LTS con winget
winget install OpenJS.NodeJS.LTS

# o con Chocolatey
choco install nodejs-lts

# (opcional) Chrome
winget install Google.Chrome

1) Clonar el repo
git clone https://github.com/<TU_USUARIO>/whatsapp-wisp-lan-pro.git
cd whatsapp-wisp-lan-pro

2) Ignorar archivos no versionables

Crea .gitignore (si no existe):

cat > .gitignore <<'EOF'
node_modules/
sessions/
.wwebjs_cache/
logs/
.pnpm-store/
.env
.DS_Store
EOF

3) Instalar dependencias
npm install


El postinstall intentará usar Chrome; si no, instalará Chromium de Puppeteer.

Ejecutar el proyecto
Desarrollo (con hot-reload)
npm run start:dev
# Servirá en http://localhost:3000

# Para detener: Ctrl + C

Producción (PM2)

Crear estructura de logs:

mkdir -p logs


(si no tienes PM2)

npm i -g pm2


Archivo ecosystem.config.js (si no lo tienes):

cat > ecosystem.config.js <<'EOF'
module.exports = {
  apps: [
    {
      name: "indexV10_3000",
      script: "src/indexV10_3000.js",
      exec_mode: "fork",
      instances: 1,
      time: true,
      merge_logs: true,
      out_file: "logs/index_out.log",
      error_file: "logs/index_err.log",
      pid_file: "logs/index.pid",
      autorestart: true,
      max_memory_restart: "600M",
      max_restarts: 10,
      min_uptime: "30s",
      restart_delay: 5000,
      kill_timeout: 10000,
      watch: false,
      ignore_watch: ["node_modules", "logs", "sessions", ".wwebjs_cache"],
      env: { NODE_ENV: "development", PORT: 3000 },
      env_production: { NODE_ENV: "production", PORT: 3000 }
    },
    {
      name: "monitor_4000",
      script: "src/Monitor-service.js",
      exec_mode: "fork",
      instances: 1,
      time: true,
      merge_logs: true,
      out_file: "logs/monitor_out.log",
      error_file: "logs/monitor_err.log",
      pid_file: "logs/monitor.pid",
      autorestart: true,
      max_memory_restart: "300M",
      max_restarts: 10,
      min_uptime: "30s",
      restart_delay: 5000,
      kill_timeout: 10000,
      watch: false,
      ignore_watch: ["node_modules", "logs", "sessions", ".wwebjs_cache"],
      env: { NODE_ENV: "development", PORT: 4000 },
      env_production: { NODE_ENV: "production", PORT: 4000 }
    }
  ]
};
EOF


Levantar con PM2:

npm run start           # pm2 start ecosystem.config.js
pm2 status


Persistir en arranque:

pm2 save
pm2 startup             # sigue las instrucciones que imprime


Logs en vivo:

npm run logs            # todos
npm run logs:index      # servicio principal
npm run logs:monitor    # servicio monitor
pm2 monit               # dashboard ncurses


Reiniciar / parar / borrar:

npm run restart:all
npm run stop:all
npm run delete:all

Endpoints de prueba (curl)
1) Vincular por QR
xdg-open "http://localhost:3000/scan-qr?clientId=miCliente" 2>/dev/null || open "http://localhost:3000/scan-qr?clientId=miCliente"

2) Estado de sesión
curl "http://localhost:3000/check-session?clientId=miCliente"

3) Enviar mensaje único
curl -X POST "http://localhost:3000/apinooficial" \
  -H "Content-Type: application/json" \
  -d '{
    "op": "sendmessagewk",
    "clientId": "miCliente",
    "phone": "51987654321",
    "type": "text",
    "message": "Hola desde la API 👋"
  }'

4) Envío masivo
curl -X POST "http://localhost:3000/apinooficial" \
  -H "Content-Type: application/json" \
  -d '{
    "op": "sendmessagewk",
    "clientId": "miCliente",
    "mensajes": [
      { "phone": "51911111111", "message": "Mensaje A" },
      { "phone": "51922222222", "message": "Mensaje B" }
    ],
    "cantidad_a_notificar": 1000
  }'

5) Forzar limpieza (rompe sesión, obliga re-QR)
curl -X POST "http://localhost:3000/force-cleanup" \
  -H "Content-Type: application/json" \
  -d '{ "clientId": "miCliente" }'

6) Listar grupos
curl -X POST "http://localhost:3000/listgroups" \
  -H "Content-Type: application/json" \
  -d '{ "token_qr": "miCliente" }'

7) Miembros de un grupo
curl -X POST "http://localhost:3000/optener_lista_del_grupo" \
  -H "Content-Type: application/json" \
  -d '{ "token_qr": "miCliente", "group_id": "1234567890" }'

Cancelar, limpiar y recuperar
Detener procesos

Dev: Ctrl + C

PM2:

npm run stop:all
npm run delete:all

Limpiar sesiones (si hay SingletonLock/ProcessSingleton)
# vía API (recomendado)
curl -X POST "http://localhost:3000/force-cleanup" \
  -H "Content-Type: application/json" \
  -d '{ "clientId": "miCliente" }'

# o manual:
rm -rf sessions/miCliente

Matar procesos huérfanos de Chrome/Chromium (si quedaran)
# Linux
pkill -9 chrome || true
pkill -9 chromium || true

# macOS
killall -9 "Google Chrome" || true
killall -9 "Chromium" || true

# Windows (PowerShell)
Stop-Process -Name chrome -Force -ErrorAction SilentlyContinue

Comandos Git útiles
# Inicializar repo (si todavía no lo subiste)
git init
git add .
git commit -m "feat: primera versión WhatsApp Wisp Lan Pro"

# Nueva rama principal (si quieres main)
git branch -M main

# Crear repo en GitHub y enlazar
git remote add origin https://github.com/<TU_USUARIO>/whatsapp-wisp-lan-pro.git
git push -u origin main

# Actualizar cambios
git add .
git commit -m "chore: ajustes README, PM2 y scripts"
git push

Notas rápidas

Formato de números: envía 51XXXXXXXXX (Perú). El servidor intenta crear chat si es “nuevo”.

Puppeteer: si no hay Chrome, usará Chromium headless.

Autostart: pm2 startup && pm2 save.

Términos de WhatsApp: automatizaciones pueden estar restringidas por los Términos. Úsalo bajo tu responsabilidad.