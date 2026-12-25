use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use tokio::sync::broadcast;

use crate::models::WsServerMessage;

#[derive(Clone)]
pub struct PresenceHub {
    pub online_users: Arc<RwLock<HashMap<String, usize>>>,
    pub tx: broadcast::Sender<WsServerMessage>,
}

impl PresenceHub {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(256);
        Self {
            online_users: Arc::new(RwLock::new(HashMap::new())),
            tx,
        }
    }

    pub fn user_connected(&self, user_id: &str) -> bool {
        let mut map = self.online_users.write().unwrap();
        let count = map.entry(user_id.to_string()).or_insert(0);
        *count += 1;
        *count == 1
    }

    pub fn user_disconnected(&self, user_id: &str) -> bool {
        let mut map = self.online_users.write().unwrap();
        if let Some(count) = map.get_mut(user_id) {
            if *count <= 1 {
                map.remove(user_id);
                return true;
            } else {
                *count -= 1;
                return false;
            }
        }
        false
    }

    pub fn online_count(&self) -> usize {
        self.online_users.read().unwrap().len()
    }

    pub fn is_online(&self, user_id: &str) -> bool {
        self.online_users.read().unwrap().contains_key(user_id)
    }

    pub fn broadcast(&self, msg: WsServerMessage) {
        let _ = self.tx.send(msg);
    }
}
