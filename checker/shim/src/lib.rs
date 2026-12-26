// Part of the Rattle course, under the Apache License 2.0 like AnTT itself.
//! The few system calls that antt makes, for a WebAssembly page: memory comes from `memory.grow`, whose pages read as zero.
#![allow(non_camel_case_types, clippy::missing_safety_doc)]
pub use real::*;
use std::sync::Mutex;
pub type sighandler_t = usize;
pub type pid_t = i32;
pub type rlim_t = u64;
#[repr(C)] pub struct rlimit { pub rlim_cur: rlim_t, pub rlim_max: rlim_t }
pub const RLIM_INFINITY: rlim_t = u64::MAX;
pub const RLIMIT_AS: c_int = 9; pub const RLIMIT_DATA: c_int = 2;
pub const PROT_NONE: c_int = 0; pub const PROT_READ: c_int = 1; pub const PROT_WRITE: c_int = 2;
pub const MAP_PRIVATE: c_int = 2; pub const MAP_ANON: c_int = 0x20; pub const MAP_ANONYMOUS: c_int = 0x20; pub const MAP_NORESERVE: c_int = 0x4000;
pub const MAP_FAILED: *mut c_void = usize::MAX as *mut c_void;
pub const MADV_FREE: c_int = 8;
pub const SIGABRT: c_int = 6; pub const SIG_ERR: sighandler_t = usize::MAX; pub const SIG_DFL: sighandler_t = 0;
pub const SIGPIPE: c_int = 13; pub const SIG_IGN: sighandler_t = 1;
const PAGE: usize = 65536;
/// What antt may take for its tables, in MiB: the page sets ANTT_SPACE.
fn space() -> u64 { std::env::var("ANTT_SPACE").ok().and_then(|s| s.parse().ok()).unwrap_or(1024_u64) << 20 }
static FREE: Mutex<Vec<(usize, usize)>> = Mutex::new(Vec::new());
pub unsafe fn getrlimit(_: c_int, l: *mut rlimit) -> c_int { unsafe { (*l).rlim_cur = space(); (*l).rlim_max = space() }; 0 }
pub unsafe fn mmap(hint: *mut c_void, len: usize, _: c_int, _: c_int, _: c_int, _: i64) -> *mut c_void {
    if !hint.is_null() { return MAP_FAILED }
    let len = len.next_multiple_of(PAGE);
    let mut free = FREE.lock().unwrap();
    if let Some(k) = free.iter().position(|f| f.1 == len) {
        let (at, _) = free.swap_remove(k);
        unsafe { std::ptr::write_bytes(at as *mut u8, 0, len) };
        return at as *mut c_void;
    }
    let at = core::arch::wasm32::memory_grow::<0>(len / PAGE);
    if at == usize::MAX { MAP_FAILED } else { (at * PAGE) as *mut c_void }
}
pub unsafe fn munmap(at: *mut c_void, len: usize) -> c_int { FREE.lock().unwrap().push((at as usize, len.next_multiple_of(PAGE))); 0 }
pub unsafe fn mprotect(_: *mut c_void, _: usize, _: c_int) -> c_int { 0 }
pub unsafe fn madvise(_: *mut c_void, _: usize, _: c_int) -> c_int { -1 }
pub unsafe fn sysconf(_: c_int) -> c_long { PAGE as c_long }
pub const _SC_PAGESIZE: c_int = 30;
pub unsafe fn signal(_: c_int, _: sighandler_t) -> sighandler_t { 0 }
pub unsafe fn raise(_: c_int) -> c_int { std::process::abort() }
pub unsafe fn kill(_: pid_t, _: c_int) -> c_int { 0 }
pub unsafe fn tcgetpgrp(_: c_int) -> pid_t { 0 }
pub unsafe fn getpgrp() -> pid_t { 1 }
