pub struct Config { pub port: u16 }
impl Config { pub fn load() -> Config { Config { port: 1 } } }
