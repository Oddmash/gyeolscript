use std::{env, fs, process::ExitCode};

include!("release.generated.rs");
include!("channel.generated.rs");

#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct Manifest {
    release: Release,
    channel: Channel,
}

fn run() -> Result<(), Box<dyn std::error::Error>> {
    let path = env::args_os().nth(1).ok_or("missing manifest path")?;
    let input = fs::read_to_string(path)?;
    let manifest: Manifest = serde_json::from_str(&input)?;
    let channel = match manifest.channel {
        Channel::Canary => "preview",
        Channel::Stable => "approved",
        Channel::_Self => "local",
    };
    println!(
        "{}@{} {} {}/{}",
        manifest.release.service,
        manifest.release.version,
        channel,
        manifest.release.r#type,
        manifest.release._self
    );
    Ok(())
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::from(1)
        }
    }
}
