import React from 'react';

/**
 * Tabla de filetes: cabecera fija, filas de 44 px, cifras a la derecha en tabular.
 * columns: [{ key, header, align?: 'right', mono?: boolean, render?: (row) => node }]
 */
export default function DataTable({ columns, rows, rowKey = 'id', caption, empty, onRowClick, className = '' }) {
  if (!rows?.length && empty) return empty;
  return (
    <div className={`overflow-x-auto rounded-lg border border-rule bg-card ${className}`}>
      <table className="w-full min-w-[560px] border-collapse text-ui">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="sticky top-0 z-[1] bg-card">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`line-label h-10 px-4 border-b border-rule whitespace-nowrap ${column.align === 'right' ? 'text-right' : 'text-left'}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row[rowKey]}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`border-b border-rule last:border-b-0 ${onRowClick ? 'cursor-pointer hover:bg-raised' : ''} transition-colors duration-[var(--t-quick)]`}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`h-11 px-4 ${column.align === 'right' ? 'text-right tabular-nums' : 'text-left'} ${
                    column.mono ? 'font-mono text-code text-ink-2' : 'text-ink'
                  }`}
                >
                  {column.render ? column.render(row) : row[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
