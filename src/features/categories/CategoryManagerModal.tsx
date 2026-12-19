import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Plus, Trash2, Check } from 'lucide-react';
import { db, type Category } from '../../db/database';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { useBackHandler } from '../../hooks/useBackHandler';
import { CATEGORY_COLORS, CATEGORY_ICON_KEYS, CategoryIcon } from '../../utils/icons';

interface CategoryManagerModalProps {
  open: boolean;
  onClose: () => void;
}

export function CategoryManagerModal({ open, onClose }: CategoryManagerModalProps) {
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const [tab, setTab] = useState<'expense' | 'income'>('expense');
  const [editing, setEditing] = useState<Category | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('tag');
  const [color, setColor] = useState(CATEGORY_COLORS[0]);

  useBackHandler(
    open && showForm,
    () => {
      setShowForm(false);
      setEditing(null);
    },
    30,
  );

  const list = categories.filter((c) => c.type === tab);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setIcon('tag');
    setColor(CATEGORY_COLORS[0]);
    setShowForm(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setIcon(cat.icon);
    setColor(cat.color);
    setShowForm(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    if (editing) {
      await db.categories.update(editing.id, { name: trimmed, icon, color });
    } else {
      const id = `custom-${Date.now()}`;
      await db.categories.add({
        id,
        name: trimmed,
        type: tab,
        icon,
        color,
        isDefault: false,
      });
    }
    setShowForm(false);
    setEditing(null);
  };

  const handleDelete = async (cat: Category) => {
    if (cat.isDefault) return;
    await db.categories.delete(cat.id);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Manage Categories"
      subtitle="Customize icons, colors, and custom categories"
    >
      {showForm ? (
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Category Name
            </label>
            <input
              type="text"
              required
              maxLength={28}
              placeholder="e.g., Coffee, Freelance, Gym"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Color
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white transition active:scale-95 cursor-pointer"
                  style={{ backgroundColor: c }}
                >
                  {color === c && <Check className="w-4 h-4" strokeWidth={2.5} />}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Icon
            </label>
            <div className="grid grid-cols-7 gap-2">
              {CATEGORY_ICON_KEYS.map((key) => {
                const selected = icon === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setIcon(key)}
                    aria-label={`Icon ${key}`}
                    className={`h-10 rounded-xl flex items-center justify-center border transition cursor-pointer ${
                      selected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)]/50 text-[var(--brand-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <CategoryIcon name={key} className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="flex-1 py-3 rounded-xl bg-[var(--bg-surface-muted)] text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl bg-[var(--brand-primary)] text-white text-sm font-semibold cursor-pointer"
            >
              {editing ? 'Update Category' : 'Create Category'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-surface-muted)]">
            <button
              type="button"
              onClick={() => setTab('expense')}
              className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                tab === 'expense'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Expense Categories
            </button>
            <button
              type="button"
              onClick={() => setTab('income')}
              className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                tab === 'income'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Income Categories
            </button>
          </div>

          <div className="space-y-2 max-h-[45dvh] overflow-y-auto pr-1">
            {list.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between p-3 rounded-2xl bg-[var(--bg-surface-muted)]/60 border border-[var(--border-subtle)]"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
                    style={{ backgroundColor: cat.color }}
                  >
                    <CategoryIcon name={cat.icon} className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{cat.name}</p>
                    <p className="text-[12.5px] text-[var(--text-muted)]">
                      {cat.isDefault ? 'Default' : 'Custom'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(cat)}
                    aria-label={`Edit ${cat.name}`}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {!cat.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleDelete(cat)}
                      aria-label={`Delete ${cat.name}`}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--status-expense)] hover:bg-[var(--status-expense)]/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="w-full py-3.5 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white font-display font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Custom Category
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
