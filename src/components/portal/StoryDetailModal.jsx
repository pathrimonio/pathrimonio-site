import React, { useState, useEffect } from 'react';
import { storyNarrationText } from '../../lib/portal/storyNarration';
import NarrationControls from './narration/NarrationControls';
import Icon from '../ui/Icon';
import ElementAnchors from './verification/ElementAnchors';
import useWorkVerification from './verification/useWorkVerification';

export default function StoryDetailModal({ 
  story, 
  isOpen, 
  onClose, 
  onUpdateStory,
  projectActors = [],
  isStaff = false
}) {
  const verification = useWorkVerification(story?.projectId, { enabled: isStaff && isOpen && Boolean(story) });
  const [formData, setFormData] = useState(null);
  const [isCustomRole, setIsCustomRole] = useState(false);

  useEffect(() => {
    if (story) {
      setFormData({ ...story });
      // Check if story's role is in projectActors
      const match = projectActors.some(a => a.name.toLowerCase() === (story.role || '').toLowerCase());
      setIsCustomRole(!match && Boolean(story.role));
    }
  }, [story, projectActors]);

  if (!isOpen || !formData) return null;

  const handleSave = (e) => {
    e.preventDefault();
    onUpdateStory(formData);
    onClose();
  };

  const currentActor = projectActors.find(a => a.name.toLowerCase() === (formData.role || '').toLowerCase());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-surface-container border border-outline-variant rounded-2xl p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
          <div className="flex items-center gap-2">
            <span className="font-space text-lg font-bold text-primary font-mono">{formData.id}</span>
            <span className="text-ink font-space font-semibold text-sm">— Detalle de Requerimiento</span>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink hover:bg-surface-container-high transition-colors" aria-label="Cerrar">
            <Icon name="close" className="text-[20px]" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <NarrationControls
            groupLabel="Narración de la historia"
            contentKey={storyNarrationText(formData)}
            scripts={[{ id: 'story', label: 'Narrar historia', getText: () => storyNarrationText(formData) }]}
          />
        </div>

        <ElementAnchors
          type="story"
          item={{ id: story.id, project_id: story.projectId, status: story.status }}
          data={verification.data}
          onChanged={verification.reload}
        />

        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-space text-xs text-ink">Módulo del Software</label>
              <input 
                type="text" 
                value={formData.module} 
                onChange={(e) => setFormData({ ...formData, module: e.target.value })}
                className="h-9 bg-surface-container-lowest border border-outline-variant rounded-xl px-2.5 text-xs text-ink"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-space text-xs text-ink">Prioridad</label>
              <select 
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                className="h-9 bg-surface-container-lowest border border-outline-variant rounded-xl px-2 text-xs text-ink"
              >
                <option>Baja</option>
                <option>Media</option>
                <option>Alta</option>
                <option>Bloqueante</option>
              </select>
            </div>
          </div>

          {/* Como (Rol) con Combobox */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label className="font-space text-xs text-ink">Como (Rol)</label>
              <span className="text-on-surface-variant font-space text-xs">
                {projectActors.length} roles registrados
              </span>
            </div>

            {!isCustomRole ? (
              <select
                value={formData.role}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__custom__') {
                    setIsCustomRole(true);
                  } else {
                    setFormData({ ...formData, role: val });
                  }
                }}
                className="h-9 bg-surface-container-lowest border border-outline-variant rounded-xl px-2.5 text-xs text-ink"
              >
                {projectActors.map((actor) => (
                  <option key={actor.id} value={actor.name}>
                    {actor.name} ({actor.category} — {actor.permissionLevel})
                  </option>
                ))}
                <option value="__custom__">+ Escribir otro rol personalizado...</option>
              </select>
            ) : (
              <div className="flex items-center gap-2">
                <input 
                  type="text" 
                  value={formData.role} 
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  placeholder="Escribe el nombre del rol..."
                  className="flex-1 h-9 bg-surface-container-lowest border border-outline-variant rounded-xl px-2.5 text-xs text-ink"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setIsCustomRole(false)}
                  className="px-2.5 py-1.5 rounded-xl bg-surface-container border border-outline-variant text-on-surface-variant hover:text-ink font-space text-xs"
                >
                  Lista
                </button>
              </div>
            )}

            {/* Actor context preview */}
            {currentActor && !isCustomRole && (
              <div className="p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Icon name={currentActor.avatarIcon || 'person'} className="text-primary text-[18px]" />
                  <span className="text-on-surface-variant text-xs truncate">
                    {currentActor.category} • {currentActor.permissionLevel}
                  </span>
                </div>
                {currentActor.systemAreas?.length > 0 && (
                  <span className="font-mono text-xs text-primary">
                    {currentActor.systemAreas.length} áreas de negocio con permisos
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-space text-xs text-ink">Quiero (Acción)</label>
            <textarea 
              rows="3"
              value={formData.action} 
              onChange={(e) => setFormData({ ...formData, action: e.target.value })}
              className="bg-surface-container-lowest border border-outline-variant rounded-xl p-2.5 text-xs text-ink resize-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-space text-xs text-ink">Para que (Beneficio)</label>
            <textarea 
              rows="2"
              value={formData.benefit} 
              onChange={(e) => setFormData({ ...formData, benefit: e.target.value })}
              className="bg-surface-container-lowest border border-outline-variant rounded-xl p-2.5 text-xs text-ink resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-space text-xs text-ink">Estado de Aprobación</label>
              <select 
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="h-9 bg-surface-container-lowest border border-outline-variant rounded-xl px-2 text-xs text-ink"
              >
                <option>Aprobado por PO</option>
                <option>Under Review</option>
                <option>Draft</option>
                <option>Approved</option>
                {!['Aprobado por PO', 'Under Review', 'Draft', 'Approved'].includes(formData.status) && <option>{formData.status}</option>}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-space text-xs text-ink">Autor</label>
              <input 
                type="text" 
                value={formData.author} 
                onChange={(e) => setFormData({ ...formData, author: e.target.value })}
                className="h-9 bg-surface-container-lowest border border-outline-variant rounded-xl px-2.5 text-xs text-ink"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-outline-variant/60">
            <button 
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-space text-on-surface-variant hover:text-ink"
            >
              Cancelar
            </button>
            <button 
              type="submit"
              className="px-5 py-2 rounded-xl bg-primary text-on-primary font-space text-xs font-bold uppercase tracking-wider shadow-md"
            >
              Guardar Cambios
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
