import React, { useState } from 'react';
import { generateTableDDL } from '../../data/initialDataModels';
import { classifyDataModelOrigin } from '../../utils/dataModelOrigin';
import Icon from '../ui/Icon';

export default function DataModelCard({
  table,
  onEdit,
  onDuplicate,
  onDelete,
  onQuickStatusChange,
  onOpenDetail,
  isSelected = false,
  onToggleSelect
}) {
  const [copiedSql, setCopiedSql] = useState(false);
  const [showAllAttributes, setShowAllAttributes] = useState(false);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Aprobado por Arquitectura':
      case 'Aprobado':
        return {
          bg: 'bg-ok/10 border-ok/30 text-ok',
          dot: 'bg-ok',
          icon: 'verified',
          label: 'Aprobado por Arquitectura'
        };
      case 'En Revisión':
        return {
          bg: 'bg-info/10 border-info/30 text-info',
          dot: 'bg-info animate-pulse',
          icon: 'hourglass_top',
          label: 'En Revisión'
        };
      case 'Deprecado':
        return {
          bg: 'bg-error/10 border-error/30 text-error',
          dot: 'bg-error',
          icon: 'cancel',
          label: 'Deprecado'
        };
      default:
        return {
          bg: 'bg-warn/10 border-warn/30 text-warn',
          dot: 'bg-amber',
          icon: 'edit_note',
          label: 'Borrador'
        };
    }
  };

  const getStorageBadge = (target) => {
    if (target?.includes('SQLite')) {
      return {
        bg: 'bg-ok/10 border-ok/30 text-ok',
        icon: 'phone_android',
        label: 'SQLite Cifrado · Móvil'
      };
    }
    if (target?.includes('Supabase')) {
      return {
        bg: 'bg-ok/10 border-ok/30 text-ok',
        icon: 'cloud_sync',
        label: 'PostgreSQL · Supabase'
      };
    }
    if (target?.includes('AWS RDS')) {
      return {
        bg: 'bg-warn/10 border-warn/30 text-warn',
        icon: 'cloud',
        label: 'PostgreSQL · AWS RDS'
      };
    }
    if (target?.includes('Redis')) {
      return {
        bg: 'bg-error/10 border-error/30 text-error',
        icon: 'memory',
        label: 'Redis · In-Memory'
      };
    }
    return {
      bg: 'bg-line-magenta/10 border-line-magenta/30 text-line-magenta',
      icon: 'database',
      label: target || 'Base de Datos'
    };
  };

  const statusMeta = getStatusBadge(table.status);
  const storageMeta = getStorageBadge(table.storageTarget);
  const originMeta = classifyDataModelOrigin(table);
  const attributes = table.attributes || [];
  const primaryKeysCount = attributes.filter(a => a.isPrimary).length;
  const foreignKeysCount = attributes.filter(a => a.foreignKey).length;

  const displayedAttributes = showAllAttributes ? attributes : attributes.slice(0, 6);

  const handleCopyDDL = (e) => {
    e.stopPropagation();
    const ddl = generateTableDDL(table);
    navigator.clipboard?.writeText(ddl);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  return (
    <article
      data-table-card-id={String(table.id)}
      className={`group bg-surface-container-low rounded-2xl p-6 flex flex-col gap-5 transition duration-200 shadow-md  ${
        isSelected
          ? 'border-2 border-primary ring-2 ring-primary/35 '
          : 'border border-outline-variant hover:border-primary/50'
      }`}
    >
      
      {/* ── 1. Header: Nombre Físico, Título & Estados ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/60 pb-4">
        <div className="flex items-center gap-3 flex-wrap min-w-0">
          {onToggleSelect && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect(String(table.id), e);
              }}
              aria-label={`Seleccionar tabla ${table.tableName}`}
              className={`w-6 h-6 rounded-md border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-primary border-primary text-on-primary'
                  : 'bg-surface-container-highest border-outline-variant text-transparent hover:border-primary/60'
              }`}
              title="Seleccionar tabla (arrastra en el área para seleccionar varias)"
            >
              <Icon name="check" className="text-[16px]" />
            </button>
          )}
          <div className="w-10 h-10 rounded-xl bg-surface-container-highest border border-primary/30 flex items-center justify-center font-space font-bold text-sm text-primary shrink-0 shadow-inner">
            <Icon name="table_chart" className="text-[22px]" />
          </div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-sm sm:text-base font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded border border-primary/20 tracking-wider">
                {table.tableName}
              </span>
              <span className="font-space text-base sm:text-lg font-bold text-ink tracking-tight truncate">
                {table.name}
              </span>
              {(table.isNewlyImported || table.author === 'Importador SQL') && (
                <span className="inline-flex items-center gap-1 font-mono text-xs bg-ok/15 text-ok border border-ok/30 px-2 py-0.5 rounded-full font-semibold shadow-sm">
                  <Icon name="terminal" className="text-caption" />
                  <span>Importada por Script SQL</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className={`inline-flex items-center gap-1 font-space text-xs px-2 py-0.5 rounded-full border font-semibold ${originMeta.badgeClass}`}>
                <Icon name={originMeta.icon} className="text-xs" />
                <span>{originMeta.badgeText}</span>
              </span>
              <span className="font-space text-xs uppercase tracking-wider px-2 py-0.5 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant font-medium">
                {table.module}
              </span>
              <span className="font-space text-xs text-on-surface-variant font-mono">
                {attributes.length} columnas ({primaryKeysCount} PK, {foreignKeysCount} FK)
              </span>
            </div>
          </div>
        </div>

        {/* Badges: Storage Engine + Status */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-space font-medium ${storageMeta.bg}`}>
            <Icon name={storageMeta.icon} className="text-[15px]" />
            <span>{storageMeta.label}</span>
          </div>

          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-space font-semibold ${statusMeta.bg}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`}></span>
            <Icon name={statusMeta.icon} className="text-[15px]" />
            <span>{statusMeta.label}</span>
          </div>
        </div>
      </div>

      {/* ── 2. Storage & Persistence Spec Banner ── */}
      <div className="bg-surface-container-highest/60 border border-outline-variant/80 rounded-xl p-3.5 flex flex-col gap-2">
        <div className="flex items-start gap-2 text-xs">
          <Icon name="hard_drive" className="text-primary text-[18px] shrink-0 mt-0.5" />
          <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
            <span className="font-space font-semibold text-ink uppercase text-xs tracking-wide">Ubicación & Cifrado:</span>
            <span className="font-jakarta text-on-surface-variant">{table.storageLocation || 'Almacenamiento gestionado en servidor cloud'}</span>
          </div>
        </div>

        {table.syncStrategy && (
          <div className="flex items-start gap-2 text-xs border-t border-outline-variant/40 pt-2">
            <Icon name="sync_alt" className="text-info text-[18px] shrink-0 mt-0.5" />
            <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
              <span className="font-space font-semibold text-info uppercase text-xs tracking-wide">Sincronización:</span>
              <span className="font-jakarta text-on-surface-variant">{table.syncStrategy}</span>
            </div>
          </div>
        )}

        {table.description && (
          <p className="font-jakarta text-xs text-on-surface-variant italic mt-1 leading-relaxed border-t border-outline-variant/40 pt-2">
            "{table.description}"
          </p>
        )}
      </div>

      {/* ── 3. Structured Attributes / Columns Table ── */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="view_column" className="text-primary text-[16px]" />
            <span className="font-space text-xs font-bold text-ink uppercase tracking-wider">
              Atributos y Estructura de Campos ({attributes.length})
            </span>
          </div>
          {attributes.length > 6 && (
            <button
              onClick={() => setShowAllAttributes(!showAllAttributes)}
              className="text-primary hover:text-ink font-space text-xs flex items-center gap-1 transition-colors"
            >
              <span>{showAllAttributes ? 'Ver menos' : `Ver todos (${attributes.length})`}</span>
              <Icon name={showAllAttributes ? 'expand_less' : 'expand_more'} className="text-sm" />
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-highest/40">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container border-b border-outline-variant text-xs font-space font-semibold uppercase tracking-wider text-on-surface-variant">
                <th className="py-2.5 px-3 w-12 text-center">Clave</th>
                <th className="py-2.5 px-3">Atributo</th>
                <th className="py-2.5 px-3">Tipo</th>
                <th className="py-2.5 px-3">Nulo</th>
                <th className="py-2.5 px-3">Default</th>
                <th className="py-2.5 px-3 min-w-[200px]">Descripción / Regla</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40 text-xs font-jakarta">
              {displayedAttributes.map((attr) => (
                <tr key={attr.id} className="hover:bg-surface-container/60 transition-colors">
                  {/* Key Type (PK / FK) */}
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    {attr.isPrimary && (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-warn/20 text-warn font-mono text-xs font-bold border border-warn/30" title="Primary Key (Clave Primaria)">
                        PK
                      </span>
                    )}
                    {attr.foreignKey && (
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-info/20 text-info font-mono text-xs font-bold border border-info/30 ml-1" title={`Foreign Key -> ${attr.foreignKey}`}>
                        FK
                      </span>
                    )}
                    {!attr.isPrimary && !attr.foreignKey && (
                      <span className="text-on-surface-variant/40">—</span>
                    )}
                  </td>

                  {/* Attribute Name */}
                  <td className="py-2.5 px-3 font-mono font-bold text-ink whitespace-nowrap">
                    {attr.name}
                  </td>

                  {/* Data Type */}
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="font-mono text-xs text-info bg-info/40 px-2 py-0.5 rounded border border-info/40">
                      {attr.type}
                    </span>
                  </td>

                  {/* Nullable */}
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {attr.isNullable ? (
                      <span className="text-warn/80 font-mono text-xs">NULL</span>
                    ) : (
                      <span className="text-ok font-mono text-xs font-semibold">NOT NULL</span>
                    )}
                  </td>

                  {/* Default Value */}
                  <td className="py-2.5 px-3 font-mono text-xs text-on-surface-variant whitespace-nowrap">
                    {attr.defaultValue || '—'}
                  </td>

                  {/* Description & Foreign Key target */}
                  <td className="py-2.5 px-3 text-on-surface-variant leading-relaxed">
                    <div>{attr.description}</div>
                    {attr.foreignKey && (
                      <div className="flex items-center gap-1 text-xs text-info font-mono mt-0.5">
                        <Icon name="link" className="text-xs" />
                        <span>Referencia: {attr.foreignKey}</span>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── 4. Cross References & Author Metadata ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant/60 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          {table.linkedStory && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-ink font-space text-xs">
              <span className="text-primary font-bold">US:</span> {table.linkedStory}
            </span>
          )}
          {table.linkedInterface && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-ink font-space text-xs">
              <span className="text-info font-bold">UI:</span> {table.linkedInterface}
            </span>
          )}
          <span className="text-on-surface-variant font-space text-xs">
            {table.version || 'v1.0'} • {table.author || 'Equipo de Arquitectura'}
          </span>
        </div>

        {/* Actions toolbar */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Copy DDL SQL */}
          <button
            onClick={handleCopyDDL}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-ink transition shadow-sm"
            title="Copiar script CREATE TABLE en SQL"
          >
            <Icon name={copiedSql ? 'check' : 'code'} className="text-[15px] text-primary" />
            <span>{copiedSql ? 'Copiado SQL' : 'Copiar DDL'}</span>
          </button>

          {/* Quick Approve / Change status */}
          <button
            onClick={() => onQuickStatusChange?.(table, table.status === 'Aprobado por Arquitectura' ? 'En Revisión' : 'Aprobado por Arquitectura')}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-ink transition-colors"
            title="Alternar estado de aprobación"
          >
            <Icon name={table.status === 'Aprobado por Arquitectura' ? 'undo' : 'verified'} className="text-[15px] text-ok" />
            <span>{table.status === 'Aprobado por Arquitectura' ? 'Desaprobar' : 'Aprobar'}</span>
          </button>

          {/* Duplicate */}
          <button
            onClick={() => onDuplicate?.(table)}
            className="p-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-ink transition-colors"
            title="Duplicar esquema de tabla"
          >
            <Icon name="content_copy" className="text-[16px]" />
          </button>

          {/* Delete */}
          <button
            onClick={() => onDelete?.(table.id)}
            className="p-1.5 rounded-lg bg-surface-container hover:bg-error/20 border border-outline-variant hover:border-error/30 text-on-surface-variant hover:text-error transition-colors"
            title="Eliminar entidad"
          >
            <Icon name="delete" className="text-[16px]" />
          </button>

          {/* Edit / Inspect Detail */}
          <button
            onClick={() => onOpenDetail?.(table)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-amber-on font-space font-semibold text-xs transition-colors shadow-sm"
            title="Inspeccionar y editar tabla"
          >
            <Icon name="edit_note" className="text-[15px]" />
            <span>Editar Esquema</span>
          </button>
        </div>
      </div>

    </article>
  );
}
