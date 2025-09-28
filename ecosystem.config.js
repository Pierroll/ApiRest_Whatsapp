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
