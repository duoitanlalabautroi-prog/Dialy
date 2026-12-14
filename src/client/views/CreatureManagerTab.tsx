import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Edit3, Eye, Play, Plus, Skull, Sparkles, Trash2, XCircle } from 'lucide-react';
import {
  BEHAVIOR_PRESET_LABELS,
  BOSS_PERK_LABELS,
  CREATURE_BASE_RADIUS,
  CREATURE_CATEGORY_LABELS,
  createDefaultCreatures,
} from '../../engine/CreatureCatalog.ts';
import type {
  BehaviorPreset,
  BossPerkType,
  CreatureCategory,
  CreatureDefinition,
  FishEntity,
  FishSpeciesKey,
  FishTier,
  RoomSnapshot,
  SpecialAbilityType,
} from '../../engine/types.ts';
import type { GameClient } from '../net/GameClient.ts';
import { drawCreatureSprite } from '../render/CreatureRenderer.ts';

interface CreatureManagerTabProps {
  client: GameClient;
  snapshot: RoomSnapshot;
}

const VISUAL_OPTIONS: Array<{ key: FishSpeciesKey; label: string }> = [
  { key: 'tropical_fish', label: 'Cá Nhiệt Đới' },
  { key: 'clownfish', label: 'Cá Hề' },
  { key: 'dash_fish', label: 'Cá Tăng Tốc (Dash)' },
  { key: 'butterfly_fish', label: 'Cá Bướm' },
  { key: 'flying_fish', label: 'Cá Chuồn' },
  { key: 'electric_eel', label: 'Lươn Điện' },
  { key: 'octopus', label: 'Bạch Tuộc' },
  { key: 'stingray', label: 'Cá Đuối' },
  { key: 'armored_turtle', label: 'Rùa Biển Bọc Giáp' },
  { key: 'great_white_shark', label: 'Cá Mập Trắng' },
  { key: 'mermaid', label: 'Nàng Tiên Cá Huyền Thoại' },
  { key: 'leviathan', label: 'Leviathan — Quái Thú Biển Sâu' },
  { key: 'giant_whale', label: 'Cá Voi Khổng Lồ' },
  { key: 'giant_shark', label: 'Cá Mập Khổng Lồ' },
  { key: 'giant_jellyfish', label: 'Sứa Khổng Lồ' },
  { key: 'ancient_turtle', label: 'Thần Rùa Cổ Đại' },
  { key: 'boss', label: 'Cá Mập Vàng Kho Báu' },
  { key: 'angler', label: 'Cá Đèn Lồng' },
  { key: 'puffer', label: 'Cá Nóc' },
  { key: 'reef', label: 'Cá Xanh Đuôi Vàng' },
];

const ALL_BEHAVIORS: BehaviorPreset[] = [
  'normal_swim',
  'slow_then_dash',
  'zigzag',
  'evasive',
  'burst_swim',
  'group_swim',
  'defensive',
  'giant_boss',
];

const LiveCreaturePreviewCanvas: React.FC<{ creature: CreatureDefinition }> = ({ creature }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;

    const previewEntity: FishEntity = {
      id: 9999,
      creatureId: creature.id,
      tier: creature.tier,
      category: creature.category,
      species: creature.visualKind,
      name: creature.name,
      isBoss: creature.isBoss,
      isMythical: creature.isMythical,
      x: canvas.width / 2,
      y: canvas.height / 2,
      vx: creature.speedBase,
      vy: 0,
      turnRate: 0.4,
      speedBase: creature.speedBase,
      speedMax: creature.speedMax,
      acceleration: creature.acceleration,
      radius: Math.min(44, (CREATURE_BASE_RADIUS[creature.visualKind] || 24) * creature.sizeScale),
      hp: creature.hpMax,
      maxHp: creature.hpMax,
      reward: creature.reward,
      phase: 0,
      wobbleAmp: 6,
      wobbleFreq: 2,
      hitFlash: 0,
      dead: false,
      koTimer: 0,
      killedBy: null,
      assistDamageByTeam: {},
      aiState: 'swim',
      aiTimer: 0,
      behaviors: creature.behaviors,
      dashCooldown: 0,
      burstCooldown: 0,
      defendCooldown: 0,
      evadeCooldown: 0,
      evadesLeft: 2,
      inkCooldown: 0,
      damageMultiplier: 1,
      schoolId: null,
      specialAbility: creature.specialAbility,
      perk: creature.perk || 'none',
      isToxic: false,
      toxicPenalty: 25,
      orbitMode: false,
      orbitAngle: 0,
      orbitRadius: 0,
      orbitSpeed: 0,
    };

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      previewEntity.phase += dt;

      // Cycle AI preview state visibly so Admin can inspect animations & telegraphs
      const cycle = elapsed % 5.5;
      if (creature.behaviors.includes('slow_then_dash')) {
        if (cycle < 1.8) previewEntity.aiState = 'swim';
        else if (cycle < 2.8) previewEntity.aiState = 'prep_dash';
        else if (cycle < 3.8) previewEntity.aiState = 'dashing';
        else previewEntity.aiState = 'recover';
      } else if (creature.behaviors.includes('defensive')) {
        if (cycle < 2.2) previewEntity.aiState = 'defending';
        else if (creature.defenseConfig.hasWeakPhase && cycle < 3.8) previewEntity.aiState = 'vulnerable';
        else previewEntity.aiState = 'swim';
      } else if (creature.behaviors.includes('burst_swim')) {
        previewEntity.aiState = cycle < 2.0 ? 'burst' : 'swim';
      } else {
        previewEntity.aiState = 'swim';
      }

      const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
      bg.addColorStop(0, '#0c5b65');
      bg.addColorStop(1, '#042731');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const moveOffsetX =
        previewEntity.aiState === 'dashing'
          ? Math.sin(elapsed * 8) * 32
          : creature.behaviors.includes('zigzag')
            ? Math.sin(elapsed * 2.5) * 24
            : Math.sin(elapsed * 1.4) * 14;
      const moveOffsetY = creature.behaviors.includes('zigzag')
        ? Math.sin(elapsed * creature.turnFrequency * 2.4) * 22
        : Math.sin(elapsed * 2.2) * 8;

      previewEntity.vx = 65;
      previewEntity.vy = Math.cos(elapsed * 2.2) * (creature.behaviors.includes('zigzag') ? 28 : 8);

      drawCreatureSprite(
        ctx,
        previewEntity,
        canvas.width / 2 + moveOffsetX,
        canvas.height / 2 + moveOffsetY,
        false
      );
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [creature]);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={156}
      className="w-full rounded-xl border border-cyan-500/50 bg-[#042731] block"
    />
  );
};

export const CreatureManagerTab: React.FC<CreatureManagerTabProps> = ({ client, snapshot }) => {
  const creatures =
    snapshot.config.creatures && snapshot.config.creatures.length > 0
      ? snapshot.config.creatures
      : createDefaultCreatures();

  const [catFilter, setCatFilter] = useState<'all' | CreatureCategory>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(creatures[0]?.id || '');
  const [editing, setEditing] = useState<CreatureDefinition | null>(null);
  const [editingOrigId, setEditingOrigId] = useState<string | undefined>(undefined);

  const filtered = useMemo(() => {
    return creatures.filter((c) => {
      if (catFilter !== 'all' && c.category !== catFilter) return false;
      if (search.trim()) {
        const needle = search.trim().toLowerCase();
        if (!`${c.id} ${c.name} ${c.category}`.toLowerCase().includes(needle)) return false;
      }
      return true;
    });
  }, [creatures, catFilter, search]);

  const selectedCreature =
    creatures.find((c) => c.id === selectedId) || filtered[0] || creatures[0];

  const countOnMap = (cid: string) =>
    snapshot.fishes.filter((f) => !f.dead && f.creatureId === cid).length;

  const openCreateModal = () => {
    const base = createDefaultCreatures()[0];
    setEditingOrigId(undefined);
    setEditing({
      ...JSON.parse(JSON.stringify(base)),
      id: `custom_${Date.now().toString().slice(-5)}`,
      name: 'Sinh vật biển mới',
      behaviors: ['normal_swim'],
    });
  };

  const openEditModal = (c: CreatureDefinition) => {
    setEditingOrigId(c.id);
    setEditing(JSON.parse(JSON.stringify(c)));
  };

  const openCloneModal = (c: CreatureDefinition) => {
    setEditingOrigId(undefined);
    setEditing({
      ...JSON.parse(JSON.stringify(c)),
      id: `${c.id}_copy_${Date.now().toString().slice(-3)}`,
      name: `${c.name} (Bản sao)`,
    });
  };

  const applyBehaviorPreset = (presetKey: 'dash' | 'zigzag_evade' | 'school' | 'tank_weak' | 'boss') => {
    if (!editing) return;
    if (presetKey === 'dash') {
      setEditing({
        ...editing,
        category: 'agile',
        behaviors: ['slow_then_dash'],
        speedBase: 65,
        speedMax: 330,
        dashConfig: { ...editing.dashConfig, dashSpeed: 315, prepSec: 0.75, dashSec: 0.65, cooldownSec: 2.8 },
      });
    } else if (presetKey === 'zigzag_evade') {
      setEditing({
        ...editing,
        category: 'evasive',
        behaviors: ['zigzag', 'evasive'],
        turnFrequency: 2.4,
        evadeConfig: { ...editing.evadeConfig, maxEvades: 2, cooldownSec: 3.4, detectRadius: 115 },
      });
    } else if (presetKey === 'school') {
      setEditing({
        ...editing,
        category: 'common',
        behaviors: ['normal_swim', 'group_swim'],
        schoolMin: 3,
        schoolMax: 5,
      });
    } else if (presetKey === 'tank_weak') {
      setEditing({
        ...editing,
        category: 'armored',
        behaviors: ['defensive', 'normal_swim'],
        specialAbility: 'weak_point',
        defenseConfig: {
          damageReduction: 0.6,
          durationSec: 2.8,
          cooldownSec: 6.5,
          hasWeakPhase: true,
          weakMultiplier: 1.5,
          weakDurationSec: 3.2,
        },
      });
    } else if (presetKey === 'boss') {
      setEditing({
        ...editing,
        category: 'mythical',
        tier: 5,
        isBoss: true,
        behaviors: ['giant_boss', 'defensive'],
        specialAbility: 'weak_point',
      });
    }
  };

  const handleSaveCreature = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    client.send('admin:creature_save', {
      editingId: editingOrigId,
      creature: editing,
    });
    setSelectedId(editing.id);
    setEditing(null);
    setEditingOrigId(undefined);
  };

  return (
    <div data-testid="creature-manager-panel" className="space-y-4">
      {/* Top Quick Spawn & Action Bar */}
      <div className="modal-ocean-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-amber-200">
            CREATURE MANAGER — HỆ SINH THÁI & AI ĐẠI DƯƠNG ({creatures.length} LOÀI)
          </h2>
          <p className="text-xs text-sky-200">
            Cấu hình thông số HP, tốc độ, AI hành vi (Dash, Zigzag, Né đạn, Giáp & Điểm yếu) hoặc thả trực tiếp lên sân đấu.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            data-testid="btn-create-creature"
            type="button"
            onClick={openCreateModal}
            className="btn-gold-arcade px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo sinh vật</span>
          </button>
          <button
            data-testid="btn-spawn-leviathan"
            type="button"
            disabled={snapshot.phase !== 'playing'}
            onClick={() => client.send('admin:creature_spawn', { creatureId: 'leviathan' })}
            className="px-3 py-2 rounded-xl bg-indigo-900 border border-indigo-300 text-indigo-100 font-bold flex items-center gap-1 disabled:opacity-45 cursor-pointer"
          >
            <Skull className="w-3.5 h-3.5" />
            <span>Thả Leviathan</span>
          </button>
          <button
            data-testid="btn-spawn-mermaid"
            type="button"
            disabled={snapshot.phase !== 'playing'}
            onClick={() => client.send('admin:creature_spawn', { creatureId: 'mermaid' })}
            className="px-3 py-2 rounded-xl bg-fuchsia-900 border border-fuchsia-300 text-fuchsia-100 font-bold flex items-center gap-1 disabled:opacity-45 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Thả Tiên Cá</span>
          </button>
          <button
            data-testid="btn-despawn-bosses"
            type="button"
            onClick={() => client.send('admin:creature_despawn', { bossesOnly: true })}
            className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-500 text-slate-200 font-bold flex items-center gap-1 cursor-pointer"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Xóa Boss</span>
          </button>
          <button
            data-testid="btn-despawn-all"
            type="button"
            onClick={() => client.send('admin:creature_despawn', {})}
            className="px-3 py-2 rounded-xl bg-red-950 border border-red-400 text-red-100 font-bold flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa hết cá</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left 8 cols: Creature List */}
        <div className="xl:col-span-8 modal-ocean-card rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên hoặc ID sinh vật..."
              className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-[#051820] border border-slate-600 text-white"
            />
            <div className="flex flex-wrap gap-1">
              {(['all', 'common', 'agile', 'evasive', 'armored', 'giant', 'mythical'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatFilter(cat)}
                    className={`px-2.5 py-1.5 rounded-lg border font-bold uppercase cursor-pointer ${
                      catFilter === cat
                        ? 'bg-amber-500 text-slate-950 border-amber-200'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {cat === 'all' ? 'Tất cả' : CREATURE_CATEGORY_LABELS[cat].replace(' Fish', '').replace(' Creature', '')}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
            {filtered.map((c) => {
              const activeCount = countOnMap(c.id);
              const isSelected = selectedCreature?.id === c.id;
              return (
                <div
                  key={c.id}
                  data-testid={`creature-row-${c.id}`}
                  onClick={() => setSelectedId(c.id)}
                  className={`p-3 rounded-xl border transition cursor-pointer flex flex-wrap items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-[#0a3642] border-amber-400'
                      : 'bg-[#051820] border-slate-700 hover:border-slate-500'
                  } ${!c.enabled ? 'opacity-55' : ''}`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-sm text-amber-200">{c.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-bold text-sky-200">
                        T{c.tier} · {CREATURE_CATEGORY_LABELS[c.category]}
                      </span>
                      {c.isBoss && (
                        <span className="px-1.5 py-0.5 rounded bg-red-900 text-[10px] font-black text-yellow-200">
                          BOSS
                        </span>
                      )}
                      {c.isMythical && (
                        <span className="px-1.5 py-0.5 rounded bg-fuchsia-900 text-[10px] font-black text-fuchsia-200">
                          MYTHICAL
                        </span>
                      )}
                      {c.perk && c.perk !== 'none' && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-900/90 border border-amber-400/60 text-[10px] font-black text-amber-200">
                          🎁 {BOSS_PERK_LABELS[c.perk]}
                        </span>
                      )}
                      {activeCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-900 text-[10px] font-black text-emerald-200">
                          Trên sân: {activeCount}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                      <span>HP: {c.hpMin}–{c.hpMax}</span>
                      <span>· Thưởng: +{c.reward}</span>
                      <span>· Tốc độ: {c.speedBase}–{c.speedMax}</span>
                      <span>· Weight: {c.spawnWeight}</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {c.behaviors.map((b) => (
                        <span
                          key={b}
                          className="px-1.5 py-0.5 rounded bg-cyan-950/90 border border-cyan-700/60 text-[10px] font-bold text-cyan-200"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-1.5 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      data-testid={`btn-spawn-creature-${c.id}`}
                      disabled={snapshot.phase !== 'playing'}
                      onClick={() => client.send('admin:creature_spawn', { creatureId: c.id })}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-800 border border-emerald-400 text-white font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                      title="Thả trực tiếp sinh vật này lên bản đồ"
                    >
                      <Play className="w-3 h-3" />
                      <span>Spawn</span>
                    </button>
                    {activeCount > 0 && (
                      <button
                        type="button"
                        onClick={() => client.send('admin:creature_despawn', { creatureId: c.id })}
                        className="px-2 py-1.5 rounded-lg bg-amber-950 border border-amber-400 text-amber-100 font-bold cursor-pointer"
                      >
                        Despawn
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => client.send('admin:creature_toggle', { creatureId: c.id })}
                      className={`px-2 py-1.5 rounded-lg border font-bold cursor-pointer ${
                        c.enabled
                          ? 'bg-sky-900 border-sky-400 text-sky-100'
                          : 'bg-slate-800 border-slate-600 text-slate-300'
                      }`}
                    >
                      {c.enabled ? 'Bật' : 'Tắt'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(c)}
                      className="p-1.5 rounded-lg bg-slate-800 border border-slate-600 text-amber-200 cursor-pointer"
                      title="Chỉnh sửa"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openCloneModal(c)}
                      className="p-1.5 rounded-lg bg-slate-800 border border-slate-600 text-sky-200 cursor-pointer"
                      title="Nhân bản"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => client.send('admin:creature_delete', { creatureId: c.id })}
                      className="p-1.5 rounded-lg bg-red-950 border border-red-500/60 text-red-200 cursor-pointer"
                      title="Xóa loài"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 4 cols: Live Canvas Sprite & AI Behavior Preview */}
        <aside className="xl:col-span-4 space-y-4">
          {selectedCreature && (
            <div className="modal-ocean-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-amber-200 flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-cyan-300" />
                  <span>XEM TRƯỚC AI & ĐỒ HỌA</span>
                </h3>
                <span className="text-[11px] font-led text-cyan-300">{selectedCreature.id}</span>
              </div>

              <LiveCreaturePreviewCanvas creature={selectedCreature} />

              <div className="text-xs space-y-1.5 bg-[#051820] p-3 rounded-xl border border-slate-700">
                <div className="font-black text-amber-200 text-sm">{selectedCreature.name}</div>
                <div className="grid grid-cols-2 gap-1.5 text-slate-300">
                  <div>HP: <span className="text-white font-bold">{selectedCreature.hpMin}–{selectedCreature.hpMax}</span></div>
                  <div>Thưởng: <span className="text-yellow-300 font-bold">+{selectedCreature.reward}</span></div>
                  <div>Tốc độ cơ bản: <span className="text-white font-bold">{selectedCreature.speedBase}</span></div>
                  <div>Tốc độ tối đa: <span className="text-cyan-300 font-bold">{selectedCreature.speedMax}</span></div>
                  <div>Độ bẻ lái: <span className="text-white font-bold">{selectedCreature.turnFrequency}</span></div>
                  <div>Đàn: <span className="text-white font-bold">{selectedCreature.schoolMin}–{selectedCreature.schoolMax}</span></div>
                </div>
                <div className="pt-1 flex flex-wrap gap-1">
                  {selectedCreature.behaviors.map((b) => (
                    <span
                      key={b}
                      className="px-2 py-0.5 rounded bg-cyan-950 border border-cyan-500/40 text-[10px] font-bold text-cyan-200"
                    >
                      {BEHAVIOR_PRESET_LABELS[b]}
                    </span>
                  ))}
                </div>
                <div className="pt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={snapshot.phase !== 'playing'}
                    onClick={() => client.send('admin:creature_spawn', { creatureId: selectedCreature.id })}
                    className="btn-gold-arcade flex-1 py-2 rounded-xl text-xs font-black disabled:opacity-45 cursor-pointer"
                  >
                    Spawn lên trận ngay
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedCreature)}
                    className="px-3 py-2 rounded-xl bg-slate-800 border border-amber-400/60 text-amber-200 text-xs font-bold cursor-pointer"
                  >
                    Sửa AI
                  </button>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* CREATURE EDITOR MODAL */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveCreature}
            className="modal-ocean-card rounded-3xl max-w-3xl w-full p-5 space-y-3 text-xs max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-amber-200">
                {editingOrigId ? `Chỉnh sửa sinh vật: ${editingOrigId}` : 'Tạo sinh vật mới'}
              </h3>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => applyBehaviorPreset('dash')}
                  className="px-2 py-1 rounded bg-sky-900 border border-sky-400 text-[10px] font-bold cursor-pointer"
                >
                  Preset: Slow→Dash
                </button>
                <button
                  type="button"
                  onClick={() => applyBehaviorPreset('zigzag_evade')}
                  className="px-2 py-1 rounded bg-indigo-900 border border-indigo-400 text-[10px] font-bold cursor-pointer"
                >
                  Preset: Zigzag + Né
                </button>
                <button
                  type="button"
                  onClick={() => applyBehaviorPreset('school')}
                  className="px-2 py-1 rounded bg-teal-900 border border-teal-400 text-[10px] font-bold cursor-pointer"
                >
                  Preset: Bơi đàn
                </button>
                <button
                  type="button"
                  onClick={() => applyBehaviorPreset('tank_weak')}
                  className="px-2 py-1 rounded bg-amber-900 border border-amber-400 text-[10px] font-bold cursor-pointer"
                >
                  Preset: Giáp + Điểm yếu
                </button>
                <button
                  type="button"
                  onClick={() => applyBehaviorPreset('boss')}
                  className="px-2 py-1 rounded bg-red-900 border border-red-400 text-[10px] font-bold cursor-pointer"
                >
                  Preset: Boss
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label>
                <span>ID sinh vật *</span>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingOrigId)}
                  value={editing.id}
                  onChange={(e) => setEditing({ ...editing, id: e.target.value })}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white disabled:opacity-60"
                />
              </label>
              <label>
                <span>Tên hiển thị *</span>
                <input
                  data-testid="input-creature-name"
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                />
              </label>
              <label>
                <span>Hình mẫu Sprite</span>
                <select
                  value={editing.visualKind}
                  onChange={(e) => setEditing({ ...editing, visualKind: e.target.value as FishSpeciesKey })}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                >
                  {VISUAL_OPTIONS.map((v) => (
                    <option key={v.key} value={v.key}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label>
                <span>Nhóm sinh vật</span>
                <select
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value as CreatureCategory })}
                  className="w-full mt-0.5 px-2 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                >
                  {Object.entries(CREATURE_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Tier (1–5)</span>
                <select
                  value={editing.tier}
                  onChange={(e) => setEditing({ ...editing, tier: Number(e.target.value) as FishTier })}
                  className="w-full mt-0.5 px-2 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                >
                  {[1, 2, 3, 4, 5].map((t) => (
                    <option key={t} value={t}>
                      Tier {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Kỹ năng đặc biệt</span>
                <select
                  value={editing.specialAbility}
                  onChange={(e) =>
                    setEditing({ ...editing, specialAbility: e.target.value as SpecialAbilityType })
                  }
                  className="w-full mt-0.5 px-2 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                >
                  <option value="none">Không có</option>
                  <option value="ink_cloud">Phun mực (Bạch tuộc)</option>
                  <option value="electric_field">Sóng điện (Lươn/Sứa)</option>
                  <option value="bubble_shield">Khiên bong bóng</option>
                  <option value="weak_point">Điểm yếu mở giáp</option>
                </select>
              </label>
              <label>
                <span>Quyền lợi hạ gục</span>
                <select
                  value={editing.perk || 'none'}
                  onChange={(e) =>
                    setEditing({ ...editing, perk: e.target.value as BossPerkType })
                  }
                  className="w-full mt-0.5 px-2 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                >
                  {(Object.entries(BOSS_PERK_LABELS) as Array<[BossPerkType, string]>).map(
                    ([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    )
                  )}
                </select>
              </label>
              <div className="flex items-center gap-3 pt-2 col-span-2 sm:col-span-4">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.isBoss}
                    onChange={(e) => setEditing({ ...editing, isBoss: e.target.checked })}
                  />
                  <span>Là Boss</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.isMythical}
                    onChange={(e) => setEditing({ ...editing, isMythical: e.target.checked })}
                  />
                  <span>Huyền thoại</span>
                </label>
              </div>
            </div>

            {/* Core Stats */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 bg-[#051820] p-3 rounded-xl border border-slate-700">
              <label>
                <span>HP Min</span>
                <input
                  type="number"
                  value={editing.hpMin}
                  onChange={(e) => setEditing({ ...editing, hpMin: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>HP Max</span>
                <input
                  type="number"
                  value={editing.hpMax}
                  onChange={(e) => setEditing({ ...editing, hpMax: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Thưởng</span>
                <input
                  type="number"
                  value={editing.reward}
                  onChange={(e) => setEditing({ ...editing, reward: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Size Scale</span>
                <input
                  type="number"
                  step="0.05"
                  value={editing.sizeScale}
                  onChange={(e) => setEditing({ ...editing, sizeScale: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Speed Base</span>
                <input
                  type="number"
                  value={editing.speedBase}
                  onChange={(e) => setEditing({ ...editing, speedBase: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Speed Max</span>
                <input
                  type="number"
                  value={editing.speedMax}
                  onChange={(e) => setEditing({ ...editing, speedMax: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Turn Freq</span>
                <input
                  type="number"
                  step="0.1"
                  value={editing.turnFrequency}
                  onChange={(e) => setEditing({ ...editing, turnFrequency: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Accel</span>
                <input
                  type="number"
                  value={editing.acceleration}
                  onChange={(e) => setEditing({ ...editing, acceleration: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Weight</span>
                <input
                  type="number"
                  value={editing.spawnWeight}
                  onChange={(e) => setEditing({ ...editing, spawnWeight: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Cooldown (s)</span>
                <input
                  type="number"
                  value={editing.spawnCooldownSec}
                  onChange={(e) => setEditing({ ...editing, spawnCooldownSec: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Đàn Min</span>
                <input
                  type="number"
                  value={editing.schoolMin}
                  onChange={(e) => setEditing({ ...editing, schoolMin: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
              <label>
                <span>Đàn Max</span>
                <input
                  type="number"
                  value={editing.schoolMax}
                  onChange={(e) => setEditing({ ...editing, schoolMax: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                />
              </label>
            </div>

            {/* Behavior Multi-Select */}
            <div className="bg-[#051820] p-3 rounded-xl border border-slate-700 space-y-2">
              <div className="font-black text-amber-200">Hành vi AI kết hợp</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {ALL_BEHAVIORS.map((bh) => {
                  const checked = editing.behaviors.includes(bh);
                  return (
                    <label key={bh} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...editing.behaviors, bh]
                            : editing.behaviors.filter((item) => item !== bh);
                          setEditing({ ...editing, behaviors: next.length ? next : ['normal_swim'] });
                        }}
                      />
                      <span>{BEHAVIOR_PRESET_LABELS[bh]}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Sub-configs for Dash / Evade / Defense */}
            {editing.behaviors.includes('slow_then_dash') && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-sky-950/30 p-3 rounded-xl border border-sky-600/40">
                <label>
                  <span>Dash Speed</span>
                  <input
                    type="number"
                    value={editing.dashConfig.dashSpeed}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        dashConfig: { ...editing.dashConfig, dashSpeed: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label>
                  <span>Prep (s)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={editing.dashConfig.prepSec}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        dashConfig: { ...editing.dashConfig, prepSec: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label>
                  <span>Dash (s)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={editing.dashConfig.dashSec}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        dashConfig: { ...editing.dashConfig, dashSec: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label>
                  <span>Nghỉ Dash (s)</span>
                  <input
                    type="number"
                    step="0.2"
                    value={editing.dashConfig.cooldownSec}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        dashConfig: { ...editing.dashConfig, cooldownSec: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label className="flex items-center gap-1.5 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.dashConfig.canTurnDuringDash}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        dashConfig: { ...editing.dashConfig, canTurnDuringDash: e.target.checked },
                      })
                    }
                  />
                  <span>Đổi hướng khi dash</span>
                </label>
              </div>
            )}

            {editing.behaviors.includes('evasive') && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-indigo-950/30 p-3 rounded-xl border border-indigo-500/40">
                <label>
                  <span>Số lần né tối đa</span>
                  <input
                    type="number"
                    value={editing.evadeConfig.maxEvades}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        evadeConfig: { ...editing.evadeConfig, maxEvades: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label>
                  <span>Hồi né (s)</span>
                  <input
                    type="number"
                    step="0.2"
                    value={editing.evadeConfig.cooldownSec}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        evadeConfig: { ...editing.evadeConfig, cooldownSec: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label>
                  <span>Tầm phát hiện đạn</span>
                  <input
                    type="number"
                    value={editing.evadeConfig.detectRadius}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        evadeConfig: { ...editing.evadeConfig, detectRadius: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label>
                  <span>Tỉ lệ vọt né</span>
                  <input
                    type="number"
                    step="0.1"
                    value={editing.evadeConfig.speedMultiplier}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        evadeConfig: { ...editing.evadeConfig, speedMultiplier: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
              </div>
            )}

            {editing.behaviors.includes('defensive') && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-amber-950/30 p-3 rounded-xl border border-amber-500/40">
                <label>
                  <span>Giảm sát thương (0-0.85)</span>
                  <input
                    type="number"
                    step="0.05"
                    value={editing.defenseConfig.damageReduction}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        defenseConfig: { ...editing.defenseConfig, damageReduction: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label>
                  <span>Giáp tồn tại (s)</span>
                  <input
                    type="number"
                    step="0.2"
                    value={editing.defenseConfig.durationSec}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        defenseConfig: { ...editing.defenseConfig, durationSec: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label>
                  <span>Hồi giáp (s)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={editing.defenseConfig.cooldownSec}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        defenseConfig: { ...editing.defenseConfig, cooldownSec: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
                <label className="flex items-center gap-1.5 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.defenseConfig.hasWeakPhase}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        defenseConfig: { ...editing.defenseConfig, hasWeakPhase: e.target.checked },
                      })
                    }
                  />
                  <span>Mở điểm yếu</span>
                </label>
                <label>
                  <span>Hệ số điểm yếu</span>
                  <input
                    type="number"
                    step="0.1"
                    value={editing.defenseConfig.weakMultiplier}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        defenseConfig: { ...editing.defenseConfig, weakMultiplier: Number(e.target.value) },
                      })
                    }
                    className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                  />
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setEditingOrigId(undefined);
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-500 font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                data-testid="btn-save-creature"
                type="submit"
                className="btn-gold-arcade px-5 py-2 rounded-xl cursor-pointer"
              >
                Lưu sinh vật
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
