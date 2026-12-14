//! Mulberry32, bit for bit the generator of `frontend/src/core/prng.ts`.
//!
//! The TypeScript side turns a draw into `draw / 2^32`; here the raw u32 is
//! kept and each operation is rewritten in integers with the same result.

/// Folds an on-chain u64 seed into a u32 starting state.
pub fn fold_seed(seed: u64) -> u32 {
    let lo = seed as u32;
    let hi = (seed >> 32) as u32;
    lo ^ hi.wrapping_mul(0x9e37_79b1)
}

pub struct Rng {
    pub state: u32,
}

impl Rng {
    pub fn new(state: u32) -> Self {
        Self { state }
    }

    pub fn next_u32(&mut self) -> u32 {
        self.state = self.state.wrapping_add(0x6d2b_79f5);
        let mut t = self.state;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        t ^ (t >> 14)
    }

    /// `floor(next() * n)`
    pub fn below(&mut self, n: usize) -> usize {
        ((u64::from(self.next_u32()) * n as u64) >> 32) as usize
    }

    /// Integer in `[min, max]`.
    pub fn int(&mut self, min: i32, max: i32) -> i32 {
        min + self.below((max - min + 1) as usize) as i32
    }

    /// `next() < num / den`
    pub fn chance(&mut self, num: u32, den: u32) -> bool {
        u64::from(self.next_u32()) * u64::from(den) < u64::from(num) << 32
    }

    /// Draws even when the slice is empty, as the TypeScript `pick` does.
    pub fn pick<T: Copy>(&mut self, items: &[T]) -> Option<T> {
        let i = self.below(items.len());
        items.get(i).copied()
    }

    pub fn shuffle<T>(&mut self, items: &mut [T]) {
        for i in (1..items.len()).rev() {
            let j = self.below(i + 1);
            items.swap(i, j);
        }
    }
}
