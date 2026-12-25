use anyhow::Result;
use lettre::message::{header::ContentType, Message};
use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Tokio1Executor};
use rand::Rng;
use tracing::{info, warn};

use crate::config::Config;

pub fn generate_otp_code() -> String {
    let mut rng = rand::thread_rng();
    format!("{:06}", rng.gen_range(100000..=999999))
}

pub async fn send_email_otp(config: &Config, to_email: &str, code: &str) -> Result<bool> {
    if !config.smtp_enabled || config.smtp_user.is_empty() {
        warn!(
            "[DEV OTP EMAIL] To: {} => Verification Code: {}",
            to_email, code
        );
        return Ok(false);
    }

    let html_body = format!(
        r#"<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:28px;background:#060911;font-family:Inter,Segoe UI,Arial,sans-serif;color:#e2e8f0;">
  <div style="max-width:480px;margin:0 auto;background:#0d1526;border:1px solid #1e293b;border-radius:18px;padding:34px;text-align:center;">
    <h1 style="color:#38bdf8;margin:0 0 6px;font-size:24px;letter-spacing:-0.5px;">AriaPlay Launcher</h1>
    <p style="color:#94a3b8;margin:0 0 24px;font-size:14px;">Your email verification code for AriaPlay</p>
    <div style="background:#040712;border:1px solid #38bdf8;border-radius:12px;padding:18px;margin:16px 0;">
      <span style="font-size:36px;letter-spacing:10px;font-weight:800;color:#22d3ee;">{}</span>
    </div>
    <p style="color:#64748b;font-size:12px;margin:0;">This code expires in 5 minutes. If you did not request this code, you can safely ignore this email.</p>
  </div>
</body>
</html>"#,
        code
    );

    let email = Message::builder()
        .from(
            format!("{} <{}>", config.smtp_from_name, config.smtp_from_email)
                .parse()
                .map_err(|e| anyhow::anyhow!("Invalid from email: {}", e))?,
        )
        .to(to_email
            .parse()
            .map_err(|e| anyhow::anyhow!("Invalid recipient email: {}", e))?)
        .subject(format!("AriaPlay Verification Code: {}", code))
        .header(ContentType::TEXT_HTML)
        .body(html_body)?;

    let mailer = AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&config.smtp_host)?
        .port(config.smtp_port)
        .credentials(Credentials::new(
            config.smtp_user.clone(),
            config.smtp_pass.clone(),
        ))
        .build();

    mailer.send(email).await?;
    info!("Sent email OTP to {}", to_email);
    Ok(true)
}

pub async fn send_phone_otp(config: &Config, to_phone: &str, code: &str) -> Result<bool> {
    let text_msg = format!("Your AriaPlay verification code is: {}", code);

    match config.sms_provider.as_str() {
        "kavenegar" if !config.kavenegar_api_key.is_empty() => {
            let client = reqwest::Client::new();
            let url = format!(
                "https://api.kavenegar.com/v1/{}/verify/lookup.json?receptor={}&token={}&template={}",
                config.kavenegar_api_key, to_phone, code, config.kavenegar_template
            );
            client.get(&url).send().await?.error_for_status()?;
            info!("Sent Kavenegar SMS OTP to {}", to_phone);
            Ok(true)
        }
        "smsir" if !config.smsir_api_key.is_empty() => {
            let client = reqwest::Client::new();
            let res = client
                .post("https://api.sms.ir/v1/send/verify")
                .header("x-api-key", &config.smsir_api_key)
                .json(&serde_json::json!({
                    "mobile": to_phone,
                    "templateId": 100000,
                    "parameters": [{ "name": "Code", "value": code }]
                }))
                .send()
                .await?;
            res.error_for_status()?;
            info!("Sent SMS.ir OTP to {}", to_phone);
            Ok(true)
        }
        "ghasedak" if !config.ghasedak_api_key.is_empty() => {
            let client = reqwest::Client::new();
            let res = client
                .post("https://api.ghasedak.me/v2/verification/send/simple")
                .header("apikey", &config.ghasedak_api_key)
                .json(&serde_json::json!({
                    "receptor": to_phone,
                    "type": 1,
                    "template": config.ghasedak_template,
                    "param1": code
                }))
                .send()
                .await?;
            res.error_for_status()?;
            info!("Sent Ghasedak OTP to {}", to_phone);
            Ok(true)
        }
        "webhook" if !config.sms_webhook_url.is_empty() => {
            let client = reqwest::Client::new();
            let mut req = client.post(&config.sms_webhook_url).json(&serde_json::json!({
                "phone": to_phone,
                "code": code,
                "message": text_msg
            }));
            if !config.sms_webhook_token.is_empty() {
                req = req.bearer_auth(&config.sms_webhook_token);
            }
            req.send().await?.error_for_status()?;
            info!("Sent Webhook SMS OTP to {}", to_phone);
            Ok(true)
        }
        _ => {
            warn!(
                "[DEV OTP SMS] To: {} => Verification Code: {}",
                to_phone, code
            );
            Ok(false)
        }
    }
}
