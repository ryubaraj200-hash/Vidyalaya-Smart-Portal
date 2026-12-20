import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Award,
  Edit3,
  Film,
  HeartHandshake,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFile, softDeleteToTrash } from '../lib/utils';
import { GalleryPlate, PlateType } from '../types/portal';

const PLATE_LABELS: Record<PlateType, string> = {
  photo: 'Photo Album',
  video: 'Video Clip',
  toppers: 'Toppers Board',
  donor: 'Donor List Plate',
  achievement: 'Achievement Plate',
  notice_plate: 'Notice Plate',
  custom: 'Custom Digital Plate',
};

export function GalleryModule() {
  const { isStaff, schoolProfile, user, notify } = usePortal();
  const [items, setItems] = useState<GalleryPlate[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<GalleryPlate | null>(null);
  const [lightbox, setLightbox] = useState<GalleryPlate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryPlate | null>(null);

  const [form, setForm] = useState({
    albumName: 'School Events 2083',
    plateType: 'photo' as PlateType,
    title: '',
    caption: '',
    mediaUrl: '',
    dateBs: `${schoolProfile.currentYearBs}/01/15`,
    highlights: '',
  });

  useEffect(() => {
    const q = query(
      collection(db, 'galleryPlates'),
      where('visibility', '==', 'school'),
      limit(120)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GalleryPlate, 'id'>),
        }));
        setItems(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'galleryPlates')
    );
  }, []);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 760, 0.65);
      setForm((prev) => ({ ...prev, mediaUrl: compressed, plateType: 'photo' }));
      notify('Photo compressed & ready to publish.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    }
  };

  const openCreate = (plateType: PlateType = 'photo') => {
    setEditing(null);
    setForm({
      albumName: plateType === 'photo' ? `School Events ${schoolProfile.academicYearBs}` : PLATE_LABELS[plateType],
      plateType,
      title: '',
      caption: '',
      mediaUrl: '',
      dateBs: `${schoolProfile.currentYearBs}/01/15`,
      highlights: '',
    });
    setShowForm(true);
  };

  const openEdit = (item: GalleryPlate) => {
    setEditing(item);
    setForm({
      albumName: item.albumName,
      plateType: item.plateType,
      title: item.title,
      caption: item.caption,
      mediaUrl: item.mediaUrl,
      dateBs: item.dateBs,
      highlights: item.highlights || '',
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      if (editing) {
        await updateDoc(doc(db, 'galleryPlates', editing.id), {
          albumName: form.albumName.trim(),
          plateType: form.plateType,
          title: form.title.trim(),
          caption: form.caption.trim(),
          mediaUrl: form.mediaUrl,
          dateBs: form.dateBs.trim(),
          highlights: form.highlights.trim(),
          updatedAt: serverTimestamp(),
        });
        notify('Gallery item / digital plate updated.', 'success');
      } else {
        const id = generateDocId('plate');
        await setDoc(doc(db, 'galleryPlates', id), {
          albumName: form.albumName.trim(),
          plateType: form.plateType,
          title: form.title.trim(),
          caption: form.caption.trim(),
          mediaUrl: form.mediaUrl,
          dateBs: form.dateBs.trim(),
          highlights: form.highlights.trim(),
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Published to School Gallery & Showcase Plates.', 'success');
      }
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'galleryPlates');
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'galleryPlates',
        originalDocId: deleteTarget.id,
        moduleName: 'Module 5 · Gallery & Plates',
        recordLabel: `${deleteTarget.title} (${deleteTarget.albumName})`,
        snapshotData: deleteTarget as unknown as Record<string, unknown>,
      });
      notify('Moved to Developer Trash Bin.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const albums = ['all', 'photo', 'video', 'plates'];
  const filtered = items.filter((i) => {
    if (filter === 'all') return true;
    if (filter === 'photo') return i.plateType === 'photo';
    if (filter === 'video') return i.plateType === 'video';
    return !['photo', 'video'].includes(i.plateType);
  });

  const plateIcon = (type: PlateType) => {
    if (type === 'donor') return <HeartHandshake className="w-5 h-5 text-amber-300" />;
    if (type === 'video') return <Film className="w-5 h-5 text-rose-300" />;
    return <Award className="w-5 h-5 text-amber-300" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Module 5 · Photo, Video & Dynamic Digital Showcase</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            School Gallery & Showcase Plates
          </h1>
        </div>
        {isStaff && (
          <button
            onClick={() => openCreate('custom')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create New Gallery Album / Digital Plate
          </button>
        )}
      </div>

      {/* Interactive Filter Control */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {albums.map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors capitalize cursor-pointer ${
                filter === tab
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'plates' ? 'Showcase Plates' : tab === 'all' ? 'All Items' : `${tab}s`}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 tabular-nums">{filtered.length} published items</span>
      </div>

      {/* Create / Edit Modal */}
      {showForm && (
        <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">
              {editing ? 'Edit Gallery Item / Plate' : 'New Gallery Album / Digital Showcase Plate'}
            </h2>
            <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plate / Media Type</label>
              <select
                value={form.plateType}
                onChange={(e) => setForm({ ...form, plateType: e.target.value as PlateType })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {(Object.keys(PLATE_LABELS) as PlateType[]).map((k) => (
                  <option key={k} value={k}>{PLATE_LABELS[k]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Album / Section Name</label>
              <input
                required
                value={form.albumName}
                onChange={(e) => setForm({ ...form, albumName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date (BS)</label>
              <input
                required
                value={form.dateBs}
                onChange={(e) => setForm({ ...form, dateBs: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. SEE Toppers Board 2082 or Sports Day"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {form.plateType === 'video' ? 'Video Embed / Direct MP4 URL' : 'Photo URL or Upload'}
              </label>
              <div className="flex gap-2">
                <input
                  value={form.mediaUrl.startsWith('data:') ? '[Uploaded compressed image]' : form.mediaUrl}
                  onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })}
                  placeholder={form.plateType === 'video' ? 'https://...' : 'Optional image URL'}
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                {form.plateType !== 'video' && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    Upload
                    <input type="file" accept="image/*" onChange={(e) => void handlePhotoUpload(e)} className="hidden" />
                  </label>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Caption / Description</label>
            <textarea
              rows={2}
              value={form.caption}
              onChange={(e) => setForm({ ...form, caption: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
            />
          </div>

          {!['photo', 'video'].includes(form.plateType) && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Digital Plate Highlights (Toppers, Donors, Achievements — one line per entry)
              </label>
              <textarea
                rows={4}
                value={form.highlights}
                onChange={(e) => setForm({ ...form, highlights: e.target.value })}
                placeholder={'1. Student Name — 3.92 GPA\n2. Donor Name — NPR 1,00,000'}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
              />
            </div>
          )}

          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg">
              {editing ? 'Update' : 'Publish'}
            </button>
          </div>
        </form>
      )}

      {/* Grid of Gallery Cards & Showcase Plates */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <ImageIcon className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-700">No gallery items or plates in this category yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((item) => {
            const isPlate = !['photo', 'video'].includes(item.plateType);
            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                {isPlate ? (
                  <div className="bg-[#0f2744] text-white p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-xs text-rose-200 font-medium">
                          {PLATE_LABELS[item.plateType]} · {item.dateBs}
                        </span>
                        {plateIcon(item.plateType)}
                      </div>
                      <h3 className="text-lg font-bold leading-snug">{item.title}</h3>
                      <p className="text-xs text-slate-300 mt-1">{item.caption}</p>
                      {item.highlights && (
                        <div className="mt-4 pt-3 border-t border-white/15 whitespace-pre-line text-sm text-slate-100 leading-relaxed font-devanagari">
                          {item.highlights}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className="relative aspect-[4/3] bg-slate-100 overflow-hidden cursor-pointer"
                    onClick={() => setLightbox(item)}
                  >
                    {item.plateType === 'video' ? (
                      <div className="w-full h-full bg-[#0f2744] text-white flex flex-col items-center justify-center p-6 text-center">
                        <Film className="w-10 h-10 text-rose-300 mb-2" />
                        <p className="text-sm font-semibold">{item.title}</p>
                        <p className="text-xs text-slate-300 mt-1">Click to open video clip</p>
                      </div>
                    ) : item.mediaUrl ? (
                      <img
                        src={item.mediaUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                    )}
                  </div>
                )}

                <div className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">
                      {item.albumName} · {item.dateBs}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 truncate mt-0.5">{item.title}</h3>
                    {!isPlate && (
                      <p className="text-xs text-slate-600 line-clamp-2 mt-1">{item.caption}</p>
                    )}
                  </div>
                  {isStaff && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => openEdit(item)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded"
                        title="Edit caption"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(item)}
                        className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Preview */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="max-w-3xl w-full bg-white rounded-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{lightbox.title}</h3>
                <p className="text-xs text-slate-500">{lightbox.albumName} · {lightbox.dateBs}</p>
              </div>
              <button onClick={() => setLightbox(null)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[65vh] overflow-hidden">
              {lightbox.plateType === 'video' && lightbox.mediaUrl ? (
                <video src={lightbox.mediaUrl} controls className="max-h-[65vh] w-full" />
              ) : (
                <img src={lightbox.mediaUrl} alt={lightbox.title} className="max-h-[65vh] w-auto object-contain" />
              )}
            </div>
            <p className="px-5 py-3 text-sm text-slate-700">{lightbox.caption}</p>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Move Gallery Item to Trash Bin?"
        description={`"${deleteTarget?.title}" will be moved to the Developer Trash Bin and can be restored anytime.`}
        confirmLabel="Move to Trash"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleSoftDelete()}
      />
    </div>
  );
}
