//! Simulação pura (sem GPU/Bevy) do Horde Breaker:
//! - FlowField 2D (BFS) para navegação O(1) de milhares de inimigos
//! - SpatialHashGrid para separação leve e hitscan/perfuração em microssegundos
//! - HordeSim para simular 2 000–5 000+ inimigos a 60 Hz fixos

use std::collections::VecDeque;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Vec2f {
    pub x: f32,
    pub y: f32,
}

impl Vec2f {
    pub const ZERO: Self = Self { x: 0.0, y: 0.0 };

    #[inline]
    pub const fn new(x: f32, y: f32) -> Self {
        Self { x, y }
    }

    #[inline]
    pub fn length_sq(self) -> f32 {
        self.x * self.x + self.y * self.y
    }

    #[inline]
    pub fn normalized(self) -> Self {
        let len_sq = self.length_sq();
        if len_sq > 1e-6 {
            let inv = len_sq.sqrt().recip();
            Self {
                x: self.x * inv,
                y: self.y * inv,
            }
        } else {
            Self::ZERO
        }
    }
}

/// Flow Field 2D calculado por BFS a partir da célula do jogador.
pub struct FlowField {
    pub width: usize,
    pub height: usize,
    pub cell_size: f32,
    pub origin_x: f32,
    pub origin_y: f32,
    blocked: Vec<bool>,
    distance: Vec<u32>,
    dirs: Vec<Vec2f>,
    last_goal: Option<(usize, usize)>,
}

impl FlowField {
    pub fn new(width: usize, height: usize, cell_size: f32) -> Self {
        let len = width * height;
        let half_w = (width as f32 * cell_size) * 0.5;
        let half_h = (height as f32 * cell_size) * 0.5;
        Self {
            width,
            height,
            cell_size,
            origin_x: -half_w,
            origin_y: -half_h,
            blocked: vec![false; len],
            distance: vec![u32::MAX; len],
            dirs: vec![Vec2f::ZERO; len],
            last_goal: None,
        }
    }

    #[inline]
    fn idx(&self, x: usize, y: usize) -> usize {
        y * self.width + x
    }

    #[inline]
    pub fn world_to_cell(&self, wx: f32, wy: f32) -> Option<(usize, usize)> {
        let gx = ((wx - self.origin_x) / self.cell_size).floor() as isize;
        let gy = ((wy - self.origin_y) / self.cell_size).floor() as isize;
        if gx >= 0 && gy >= 0 && (gx as usize) < self.width && (gy as usize) < self.height {
            Some((gx as usize, gy as usize))
        } else {
            None
        }
    }

    pub fn set_blocked(&mut self, x: usize, y: usize, is_blocked: bool) {
        if x < self.width && y < self.height {
            let i = self.idx(x, y);
            self.blocked[i] = is_blocked;
            self.last_goal = None;
        }
    }

    pub fn block_circle(&mut self, cx: f32, cy: f32, radius: f32) {
        let r_sq = radius * radius;
        for y in 0..self.height {
            let wy = self.origin_y + (y as f32 + 0.5) * self.cell_size;
            for x in 0..self.width {
                let wx = self.origin_x + (x as f32 + 0.5) * self.cell_size;
                let dx = wx - cx;
                let dy = wy - cy;
                if dx * dx + dy * dy <= r_sq {
                    let i = self.idx(x, y);
                    self.blocked[i] = true;
                }
            }
        }
        self.last_goal = None;
    }

    pub fn is_blocked_world(&self, wx: f32, wy: f32) -> bool {
        match self.world_to_cell(wx, wy) {
            Some((x, y)) => self.blocked[self.idx(x, y)],
            None => true,
        }
    }

    pub fn rebuild_if_needed(&mut self, wx: f32, wy: f32) -> bool {
        let Some((gx, gy)) = self.world_to_cell(wx, wy) else {
            return false;
        };
        if self.last_goal == Some((gx, gy)) {
            return false;
        }
        self.rebuild(gx, gy);
        true
    }

    pub fn rebuild(&mut self, goal_x: usize, goal_y: usize) {
        self.distance.fill(u32::MAX);
        self.dirs.fill(Vec2f::ZERO);
        if goal_x >= self.width || goal_y >= self.height {
            return;
        }
        let start = self.idx(goal_x, goal_y);
        if self.blocked[start] {
            return;
        }

        self.last_goal = Some((goal_x, goal_y));
        let mut queue = VecDeque::with_capacity(self.width * self.height / 2);
        self.distance[start] = 0;
        queue.push_back((goal_x, goal_y));

        const CARDINALS: [(isize, isize); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];
        while let Some((cx, cy)) = queue.pop_front() {
            let base_dist = self.distance[self.idx(cx, cy)];
            for (dx, dy) in CARDINALS {
                let nx = cx as isize + dx;
                let ny = cy as isize + dy;
                if nx < 0 || ny < 0 || nx >= self.width as isize || ny >= self.height as isize {
                    continue;
                }
                let (ux, uy) = (nx as usize, ny as usize);
                let ni = self.idx(ux, uy);
                if !self.blocked[ni] && self.distance[ni] == u32::MAX {
                    self.distance[ni] = base_dist + 1;
                    queue.push_back((ux, uy));
                }
            }
        }

        const NEIGHBORS: [(isize, isize); 8] = [
            (1, 0), (-1, 0), (0, 1), (0, -1),
            (1, 1), (1, -1), (-1, 1), (-1, -1),
        ];
        for y in 0..self.height {
            for x in 0..self.width {
                let i = self.idx(x, y);
                let mut best_d = self.distance[i];
                if best_d == u32::MAX || best_d == 0 {
                    continue;
                }
                let mut best_dir = Vec2f::ZERO;
                for (dx, dy) in NEIGHBORS {
                    let nx = x as isize + dx;
                    let ny = y as isize + dy;
                    if nx < 0 || ny < 0 || nx >= self.width as isize || ny >= self.height as isize {
                        continue;
                    }
                    let d = self.distance[self.idx(nx as usize, ny as usize)];
                    if d < best_d {
                        best_d = d;
                        best_dir = Vec2f::new(dx as f32, dy as f32).normalized();
                    }
                }
                self.dirs[i] = best_dir;
            }
        }
    }

    #[inline]
    pub fn direction_at(&self, x: usize, y: usize) -> Vec2f {
        if x < self.width && y < self.height {
            self.dirs[self.idx(x, y)]
        } else {
            Vec2f::ZERO
        }
    }

    #[inline]
    pub fn sample_world(&self, wx: f32, wy: f32) -> Vec2f {
        match self.world_to_cell(wx, wy) {
            Some((x, y)) => self.dirs[self.idx(x, y)],
            None => Vec2f::ZERO,
        }
    }
}

/// Grelha espacial fixa (sem alocações por frame após warm-up) para 2 000–5 000+ inimigos.
pub struct SpatialHashGrid {
    width: usize,
    height: usize,
    cell_size: f32,
    origin_x: f32,
    origin_y: f32,
    cells: Vec<Vec<usize>>,
}

impl SpatialHashGrid {
    pub fn new(width: usize, height: usize, cell_size: f32) -> Self {
        let half_w = (width as f32 * cell_size) * 0.5;
        let half_h = (height as f32 * cell_size) * 0.5;
        Self {
            width,
            height,
            cell_size,
            origin_x: -half_w,
            origin_y: -half_h,
            cells: (0..width * height).map(|_| Vec::with_capacity(8)).collect(),
        }
    }

    pub fn clear(&mut self) {
        for c in &mut self.cells {
            c.clear();
        }
    }

    #[inline]
    fn cell_coords(&self, x: f32, y: f32) -> Option<(usize, usize)> {
        let gx = ((x - self.origin_x) / self.cell_size).floor() as isize;
        let gy = ((y - self.origin_y) / self.cell_size).floor() as isize;
        if gx >= 0 && gy >= 0 && (gx as usize) < self.width && (gy as usize) < self.height {
            Some((gx as usize, gy as usize))
        } else {
            None
        }
    }

    #[inline]
    pub fn insert(&mut self, index: usize, x: f32, y: f32) {
        if let Some((cx, cy)) = self.cell_coords(x, y) {
            self.cells[cy * self.width + cx].push(index);
        }
    }

    pub fn for_each_neighbor(&self, x: f32, y: f32, mut f: impl FnMut(usize)) {
        let Some((cx, cy)) = self.cell_coords(x, y) else {
            return;
        };
        let min_x = cx.saturating_sub(1);
        let max_x = (cx + 1).min(self.width - 1);
        let min_y = cy.saturating_sub(1);
        let max_y = (cy + 1).min(self.height - 1);
        for gy in min_y..=max_y {
            let row = gy * self.width;
            for gx in min_x..=max_x {
                for &id in &self.cells[row + gx] {
                    f(id);
                }
            }
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct Enemy {
    pub x: f32,
    pub z: f32,
    pub yaw: f32,
    pub hp: f32,
    pub speed: f32,
    pub phase: f32,
    pub hit_flash: f32,
    pub alive: bool,
}

#[derive(Debug, Clone, Copy)]
pub struct ShotHit {
    pub enemy_index: usize,
    pub x: f32,
    pub z: f32,
    pub killed: bool,
}

/// Núcleo de simulação da horda (data-oriented, zero dependências gráficas).
pub struct HordeSim {
    pub enemies: Vec<Enemy>,
    pub flow: FlowField,
    pub grid: SpatialHashGrid,
    pub island_radius: f32,
    pub kills: u32,
    rng_state: u64,
}

impl HordeSim {
    pub fn new(capacity: usize, island_radius: f32, seed: u64) -> Self {
        let grid_dim = ((island_radius * 2.4) / 2.0).ceil() as usize;
        Self {
            enemies: Vec::with_capacity(capacity),
            flow: FlowField::new(grid_dim, grid_dim, 2.0),
            grid: SpatialHashGrid::new(grid_dim, grid_dim, 2.0),
            island_radius,
            kills: 0,
            rng_state: seed.max(1),
        }
    }

    #[inline]
    fn next_f32(&mut self) -> f32 {
        // xorshift64 determinístico
        let mut x = self.rng_state;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.rng_state = x;
        ((x >> 40) as f32) / ((1u32 << 24) as f32)
    }

    pub fn spawn_ring(&mut self, count: usize, min_r: f32, max_r: f32) {
        let pi2 = std::f32::consts::TAU;
        for _ in 0..count {
            let angle = self.next_f32() * pi2;
            let r = min_r + self.next_f32() * (max_r - min_r);
            let x = angle.cos() * r;
            let z = angle.sin() * r;
            let speed = 3.6 + self.next_f32() * 1.4;
            let phase = self.next_f32() * pi2;
            self.enemies.push(Enemy {
                x,
                z,
                yaw: (-z).atan2(-x),
                hp: 40.0,
                speed,
                phase,
                hit_flash: 0.0,
                alive: true,
            });
        }
    }

    pub fn respawn_dead_on_coast(&mut self, player_x: f32, player_z: f32, max_per_tick: usize) {
        let pi2 = std::f32::consts::TAU;
        let mut spawned = 0;
        let len = self.enemies.len();
        for i in 0..len {
            if spawned >= max_per_tick {
                break;
            }
            if !self.enemies[i].alive {
                let angle = self.next_f32() * pi2;
                let r = (self.island_radius - 6.0) + self.next_f32() * 4.0;
                let x = angle.cos() * r;
                let z = angle.sin() * r;
                let dx = player_x - x;
                let dz = player_z - z;
                if dx * dx + dz * dz < 144.0 {
                    continue;
                }
                let speed = 3.6 + self.next_f32() * 1.4;
                let phase = self.next_f32() * pi2;
                self.enemies[i] = Enemy {
                    x,
                    z,
                    yaw: dx.atan2(dz),
                    hp: 40.0,
                    speed,
                    phase,
                    hit_flash: 0.0,
                    alive: true,
                };
                spawned += 1;
            }
        }
    }

    /// Atualiza 1 tick fixo de todos os inimigos (Flow Field + Separação + Clamp na ilha).
    pub fn step(&mut self, player_x: f32, player_z: f32, dt: f32) -> u32 {
        self.flow.rebuild_if_needed(player_x, player_z);
        self.grid.clear();
        for (i, e) in self.enemies.iter().enumerate() {
            if e.alive {
                self.grid.insert(i, e.x, e.z);
            }
        }

        let sep_radius = 1.05_f32;
        let sep_r_sq = sep_radius * sep_radius;
        let max_r = self.island_radius - 1.5;
        let mut player_hits = 0u32;

        // Calcula deslocamentos lendo posições anteriores (evita bias de ordem)
        let len = self.enemies.len();
        let mut next_pos: Vec<(f32, f32, f32)> = Vec::with_capacity(len);
        for i in 0..len {
            let e = self.enemies[i];
            if !e.alive {
                next_pos.push((e.x, e.z, e.yaw));
                continue;
            }
            let to_px = player_x - e.x;
            let to_pz = player_z - e.z;
            let dist_sq = to_px * to_px + to_pz * to_pz;

            let flow_dir = if dist_sq < 25.0 {
                Vec2f::new(to_px, to_pz).normalized()
            } else {
                let f = self.flow.sample_world(e.x, e.z);
                if f.length_sq() > 0.01 {
                    f
                } else {
                    Vec2f::new(to_px, to_pz).normalized()
                }
            };

            let mut sep_x = 0.0_f32;
            let mut sep_z = 0.0_f32;
            let mut neighbors = 0u32;
            self.grid.for_each_neighbor(e.x, e.z, |j| {
                if j == i || neighbors >= 6 {
                    return;
                }
                let o = self.enemies[j];
                let dx = e.x - o.x;
                let dz = e.z - o.z;
                let d2 = dx * dx + dz * dz;
                if d2 > 1e-4 && d2 < sep_r_sq {
                    let inv = (sep_radius - d2.sqrt()) / d2.sqrt();
                    sep_x += dx * inv;
                    sep_z += dz * inv;
                    neighbors += 1;
                }
            });

            let vx = flow_dir.x * e.speed + sep_x * 2.6;
            let vz = flow_dir.y * e.speed + sep_z * 2.6;
            let mut nx = e.x + vx * dt;
            let mut nz = e.z + vz * dt;

            if self.flow.is_blocked_world(nx, nz) {
                nx = e.x;
                nz = e.z;
            }
            let r_sq = nx * nx + nz * nz;
            if r_sq > max_r * max_r {
                let s = max_r / r_sq.sqrt();
                nx *= s;
                nz *= s;
            }

            if dist_sq < 1.15 * 1.15 {
                player_hits += 1;
            }
            let yaw = if vx * vx + vz * vz > 0.04 {
                vx.atan2(vz)
            } else {
                e.yaw
            };
            next_pos.push((nx, nz, yaw));
        }

        for (i, (nx, nz, yaw)) in next_pos.into_iter().enumerate() {
            let e = &mut self.enemies[i];
            if e.alive {
                e.x = nx;
                e.z = nz;
                e.yaw = yaw;
                e.hit_flash = (e.hit_flash - dt * 6.0).max(0.0);
            }
        }

        player_hits
    }

    /// Disparo hitscan com perfuração (pierce) usando o SpatialHashGrid.
    pub fn fire_ray(
        &mut self,
        ox: f32,
        oz: f32,
        dir_x: f32,
        dir_z: f32,
        range: f32,
        damage: f32,
        pierce: usize,
    ) -> Vec<ShotHit> {
        let d = Vec2f::new(dir_x, dir_z).normalized();
        if d.length_sq() < 0.5 {
            return Vec::new();
        }
        let hit_radius = 0.72_f32;
        let hit_r_sq = hit_radius * hit_radius;
        let mut candidates: Vec<(f32, usize)> = Vec::new();
        let steps = (range / 1.5).ceil() as usize;

        for s in 0..=steps {
            let t = (s as f32 * 1.5).min(range);
            let px = ox + d.x * t;
            let pz = oz + d.y * t;
            self.grid.for_each_neighbor(px, pz, |idx| {
                let e = self.enemies[idx];
                if !e.alive {
                    return;
                }
                let rx = e.x - ox;
                let rz = e.z - oz;
                let proj = rx * d.x + rz * d.y;
                if proj < 0.0 || proj > range {
                    return;
                }
                let perp_x = rx - d.x * proj;
                let perp_z = rz - d.y * proj;
                if perp_x * perp_x + perp_z * perp_z <= hit_r_sq {
                    if !candidates.iter().any(|&(_, existing)| existing == idx) {
                        candidates.push((proj, idx));
                    }
                }
            });
        }

        candidates.sort_by(|a, b| a.0.total_cmp(&b.0));
        let mut hits = Vec::new();
        for (_, idx) in candidates.into_iter().take(pierce.max(1)) {
            let e = &mut self.enemies[idx];
            if !e.alive {
                continue;
            }
            e.hp -= damage;
            e.hit_flash = 1.0;
            // Pequeno knockback
            e.x += d.x * 0.45;
            e.z += d.y * 0.45;
            let killed = e.hp <= 0.0;
            if killed {
                e.alive = false;
                self.kills += 1;
            }
            hits.push(ShotHit {
                enemy_index: idx,
                x: e.x,
                z: e.z,
                killed,
            });
        }
        hits
    }

    pub fn alive_count(&self) -> usize {
        self.enemies.iter().filter(|e| e.alive).count()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flow_field_routes_around_wall() {
        let mut ff = FlowField::new(8, 8, 1.0);
        for y in 0..6 {
            ff.set_blocked(4, y, true);
        }
        ff.rebuild(6, 2);
        let dir = ff.direction_at(2, 2);
        assert!(dir.x != 0.0 || dir.y != 0.0, "célula acessível deve ter direção");
        assert_eq!(ff.direction_at(4, 2), Vec2f::ZERO, "parede não tem direção");
    }

    #[test]
    fn horde_2000_steps_and_pierces() {
        let mut sim = HordeSim::new(2000, 60.0, 42);
        sim.spawn_ring(2000, 12.0, 55.0);
        assert_eq!(sim.alive_count(), 2000);

        for _ in 0..5 {
            sim.step(0.0, 0.0, 1.0 / 60.0);
        }
        // Coloca 2 inimigos em linha reta à frente do jogador para testar perfuração
        sim.enemies[0].x = 0.0;
        sim.enemies[0].z = 5.0;
        sim.enemies[0].hp = 20.0;
        sim.enemies[1].x = 0.0;
        sim.enemies[1].z = 8.0;
        sim.enemies[1].hp = 20.0;
        sim.step(0.0, 0.0, 1.0 / 60.0);

        let hits = sim.fire_ray(0.0, 0.0, 0.0, 1.0, 30.0, 25.0, 2);
        assert_eq!(hits.len(), 2, "tiro com pierce=2 deve atingir ambos");
        assert!(hits.iter().all(|h| h.killed));
        assert_eq!(sim.kills, 2);
    }
}
