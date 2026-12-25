use std::env;

#[derive(Clone, Debug)]
pub struct Config {
    pub host: String,
    pub port: u16,
    pub public_url: String,
    pub database_path: String,
    pub uploads_dir: String,
    pub covers_dir: String,
    pub jwt_secret: String,
    pub dev_mode: bool,
    pub admin_username: String,
    pub admin_email: String,
    pub admin_password: String,
    pub admin_phone: String,
    pub smtp_enabled: bool,
    pub smtp_host: String,
    pub smtp_port: u16,
    pub smtp_user: String,
    pub smtp_pass: String,
    pub smtp_from_name: String,
    pub smtp_from_email: String,
    pub sms_provider: String,
    pub kavenegar_api_key: String,
    pub kavenegar_template: String,
    pub smsir_api_key: String,
    pub ghasedak_api_key: String,
    pub ghasedak_template: String,
    pub sms_webhook_url: String,
    pub sms_webhook_token: String,
}

impl Config {
    pub fn from_env() -> Self {
        let _ = dotenvy::dotenv();

        let host = env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(8080);
        let default_public = format!("http://127.0.0.1:{}", port);

        Self {
            host,
            port,
            public_url: env::var("PUBLIC_URL").unwrap_or(default_public),
            database_path: env::var("DATABASE_PATH").unwrap_or_else(|_| "./data/ariaplay.db".to_string()),
            uploads_dir: env::var("UPLOADS_DIR").unwrap_or_else(|_| "./data/games".to_string()),
            covers_dir: env::var("COVERS_DIR").unwrap_or_else(|_| "./data/covers".to_string()),
            jwt_secret: env::var("JWT_SECRET")
                .unwrap_or_else(|_| "ariaplay-super-secret-jwt-key-change-in-vps".to_string()),
            dev_mode: env::var("DEV_MODE")
                .map(|v| v == "true" || v == "1")
                .unwrap_or(true),
            admin_username: env::var("ADMIN_USERNAME").unwrap_or_else(|_| "admin".to_string()),
            admin_email: env::var("ADMIN_EMAIL").unwrap_or_else(|_| "admin@ariaplay.local".to_string()),
            admin_password: env::var("ADMIN_PASSWORD").unwrap_or_else(|_| "Admin1234!".to_string()),
            admin_phone: env::var("ADMIN_PHONE").unwrap_or_else(|_| "+15550192834".to_string()),
            smtp_enabled: env::var("SMTP_ENABLED")
                .map(|v| v == "true" || v == "1")
                .unwrap_or(false),
            smtp_host: env::var("SMTP_HOST").unwrap_or_else(|_| "smtp.gmail.com".to_string()),
            smtp_port: env::var("SMTP_PORT")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(587),
            smtp_user: env::var("SMTP_USER").unwrap_or_default(),
            smtp_pass: env::var("SMTP_PASS").unwrap_or_default(),
            smtp_from_name: env::var("SMTP_FROM_NAME")
                .unwrap_or_else(|_| "AriaPlay Launcher".to_string()),
            smtp_from_email: env::var("SMTP_FROM_EMAIL").unwrap_or_default(),
            sms_provider: env::var("SMS_PROVIDER").unwrap_or_else(|_| "dev".to_string()).to_lowercase(),
            kavenegar_api_key: env::var("KAVENEGAR_API_KEY").unwrap_or_default(),
            kavenegar_template: env::var("KAVENEGAR_TEMPLATE").unwrap_or_else(|_| "verify".to_string()),
            smsir_api_key: env::var("SMSIR_API_KEY").unwrap_or_default(),
            ghasedak_api_key: env::var("GHASEDAK_API_KEY").unwrap_or_default(),
            ghasedak_template: env::var("GHASEDAK_TEMPLATE").unwrap_or_else(|_| "ariaplay".to_string()),
            sms_webhook_url: env::var("SMS_WEBHOOK_URL").unwrap_or_default(),
            sms_webhook_token: env::var("SMS_WEBHOOK_TOKEN").unwrap_or_default(),
        }
    }
}
