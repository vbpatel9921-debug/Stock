import { useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_FINISHES,
  DEFAULT_SHEET_SIZES,
  DEFAULT_THICKNESSES,
  type MasterListKey,
} from '../types/inventory';

export interface MasterLists {
  finishes: string[];
  thicknesses: string[];
  sheetSizes: string[];
  categories: string[];
}

interface MasterAttributesPanelProps {
  lists: MasterLists;
  saving: boolean;
  onSaveLists: (next: MasterLists, message: string) => Promise<void>;
}

const SECTIONS: {
  key: MasterListKey;
  title: string;
  subtitle: string;
  placeholder: string;
  maxLen: number;
  defaults: string[];
}[] = [
  {
    key: 'thicknesses',
    title: 'Thickness Master',
    subtitle: 'Add custom sheet thicknesses (e.g. 0.72mm, 0.92mm, 1.0mm, 2.0mm, 6mm Compact)',
    placeholder: 'e.g. 0.92mm',
    maxLen: 25,
    defaults: DEFAULT_THICKNESSES,
  },
  {
    key: 'finishes',
    title: 'Finish Master',
    subtitle: 'Add surface finishes (e.g. Zero Finish (ZF), Super Matte, Fluted, Mirror Gloss)',
    placeholder: 'e.g. Zero Finish (ZF)',
    maxLen: 40,
    defaults: DEFAULT_FINISHES,
  },
  {
    key: 'sheetSizes',
    title: 'Sheet Size Master',
    subtitle: 'Add laminate sheet dimensions (e.g. 8x4 ft, 9x4 ft, 10x4.25 ft, 7x3 ft)',
    placeholder: 'e.g. 9x4 ft',
    maxLen: 30,
    defaults: DEFAULT_SHEET_SIZES,
  },
  {
    key: 'categories',
    title: 'Category Master',
    subtitle: 'Add laminate categories (e.g. Woodgrain, Door Skin, Liner, Acrylic, PVC)',
    placeholder: 'e.g. Acrylic',
    maxLen: 60,
    defaults: DEFAULT_CATEGORIES,
  },
];

export function MasterAttributesPanel({
  lists,
  saving,
  onSaveLists,
}: MasterAttributesPanelProps) {
  const [inputs, setInputs] = useState<Record<MasterListKey, string>>({
    thicknesses: '',
    finishes: '',
    sheetSizes: '',
    categories: '',
  });
  const [errorByKey, setErrorByKey] = useState<Partial<Record<MasterListKey, string>>>({});

  const handleAdd = async (
    key: MasterListKey,
    title: string,
    maxLen: number,
    e: React.FormEvent
  ) => {
    e.preventDefault();
    const raw = inputs[key].trim().slice(0, maxLen);
    if (!raw) return;

    const existing = lists[key];
    if (existing.some((item) => item.toLowerCase() === raw.toLowerCase())) {
      setErrorByKey((prev) => ({ ...prev, [key]: `"${raw}" already exists.` }));
      return;
    }
    if (existing.length >= 60) {
      setErrorByKey((prev) => ({ ...prev, [key]: 'Maximum 60 items allowed per master list.' }));
      return;
    }

    setErrorByKey((prev) => ({ ...prev, [key]: undefined }));
    const next: MasterLists = {
      ...lists,
      [key]: [...existing, raw],
    };
    setInputs((prev) => ({ ...prev, [key]: '' }));
    await onSaveLists(next, `Added "${raw}" to ${title}.`);
  };

  const handleRemove = async (key: MasterListKey, title: string, valueToRemove: string) => {
    const existing = lists[key];
    if (existing.length <= 1) {
      setErrorByKey((prev) => ({
        ...prev,
        [key]: 'At least one option must remain in the list.',
      }));
      return;
    }
    setErrorByKey((prev) => ({ ...prev, [key]: undefined }));
    const next: MasterLists = {
      ...lists,
      [key]: existing.filter((item) => item !== valueToRemove),
    };
    await onSaveLists(next, `Removed "${valueToRemove}" from ${title}.`);
  };

  const handleResetDefaults = async (
    key: MasterListKey,
    title: string,
    defaults: string[]
  ) => {
    const merged = Array.from(new Set([...lists[key], ...defaults])).slice(0, 60);
    setErrorByKey((prev) => ({ ...prev, [key]: undefined }));
    await onSaveLists({ ...lists, [key]: merged }, `Restored default options in ${title}.`);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Manage Thickness, Finish, Sheet Size &amp; Category
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Any option added here automatically appears across Design Master, Add Stock, and
            Inventory filters in real time.
          </p>
        </div>
        {saving && <span className="text-xs font-medium text-blue-700">Saving changes...</span>}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {SECTIONS.map((sec) => {
          const items = lists[sec.key];
          return (
            <section
              key={sec.key}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{sec.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{sec.subtitle}</p>
                </div>
                <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                  {items.length}
                </span>
              </div>

              <div className="p-5 space-y-4 flex-1 flex flex-col">
                <form
                  onSubmit={(e) => void handleAdd(sec.key, sec.title, sec.maxLen, e)}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    maxLength={sec.maxLen}
                    value={inputs[sec.key]}
                    onChange={(e) =>
                      setInputs((prev) => ({ ...prev, [sec.key]: e.target.value }))
                    }
                    placeholder={sec.placeholder}
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700"
                  />
                  <button
                    type="submit"
                    disabled={saving || !inputs[sec.key].trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </form>

                {errorByKey[sec.key] && (
                  <p className="text-xs text-red-700">{errorByKey[sec.key]}</p>
                )}

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-60 overflow-y-auto flex-1">
                  {items.map((value) => (
                    <div
                      key={value}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                    >
                      <span className="text-xs font-medium text-slate-800 font-mono">{value}</span>
                      <button
                        type="button"
                        disabled={saving || items.length <= 1}
                        title={`Remove ${value}`}
                        onClick={() => void handleRemove(sec.key, sec.title, value)}
                        className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 disabled:opacity-30 rounded transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleResetDefaults(sec.key, sec.title, sec.defaults)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore defaults
                  </button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
