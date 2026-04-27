module.exports = {
  apps: [{
    name: 'dobacksoft-backend',
    script: 'ts-node',
    args: '--transpile-only src/index.ts',
    cwd: '/root/dobacksoft/backend',
    env_file: '/root/dobacksoft/.env',
    env: {
      NODE_ENV: 'production'
    },
    instances: 1,
    exec_mode: 'fork',
    watch: false,
    max_memory_restart: '1G',
    error_file: '/root/.pm2/logs/dobacksoft-backend-error.log',
    out_file: '/root/.pm2/logs/dobacksoft-backend-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true
  }]
};
