#!/bin/sh
# Builds the proof checker for the page. Usage: checker/build.sh <empty folder to work in>
# It needs git and rustup, about 5 GB of disk space, and some 10 minutes.
set -e
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1" && cd "$1"
git clone https://github.com/anthropics/rattle
cd rattle && git checkout 3237c1496bb7566637d2bacf51c67d8c984d4e56 && cd antt
patch -p1 < "$here/antt.patch"
cp -R "$here/shim" shim
cp "$here/Cargo.lock" Cargo.lock
rustup toolchain install nightly-2026-08-15 --profile minimal --no-self-update --component rust-src --target wasm32-wasip1
# A panic has to unwind, because AnTT recovers from some. So the standard library is built again, with exceptions.
# The remapped paths keep the folders of this computer out of the finished file.
export RUSTFLAGS="--remap-path-prefix=$(pwd -P)=/antt --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo --remap-path-prefix=$(rustc +nightly-2026-08-15 --print sysroot)=/rust -Cpanic=unwind -Ctarget-feature=+exception-handling,+bulk-memory,+simd128 -Clink-arg=-zstack-size=67108864 -Clink-arg=--max-memory=4294967296"
# ANTT_WEB_BUILD names this build in AnTT's cache. Change it whenever antt.patch or shim changes.
export ANTT_WEB_BUILD=course-2 CARGO_PROFILE_RELEASE_STRIP=symbols CARGO_PROFILE_RELEASE_LTO=thin CARGO_PROFILE_RELEASE_OPT_LEVEL=s
cargo +nightly-2026-08-15 build --locked --release -p antt --target wasm32-wasip1 -Zbuild-std=std,panic_unwind
if strings -a target/wasm32-wasip1/release/antt.wasm | grep -qF -e "$HOME" -e "$(pwd -P)"; then echo "The build contains paths of this computer" >&2; exit 1; fi
node "$here/../scripts/pack-checker.js" target/wasm32-wasip1/release/antt.wasm lib
