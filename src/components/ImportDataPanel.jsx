import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  Check,
  X,
} from 'lucide-react';
import { EXCEL_HEADERS } from '../data/constants';
import {
  parseSpreadsheetFile,
  downloadExcelTemplate,
} from '../utils/excel';

export function ImportDataPanel({ onImportRecords, onCancel }) {
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [previewRows, setPreviewRows] = useState([]);
  const [importMode, setImportMode] = useState('append');
  const [error, setError] = useState('');
  const [isParsing, setIsParsing] = useState(false);

  const handleFile = async (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setError('Unsupported file format. Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.');
      return;
    }

    setError('');
    setIsParsing(true);
    setFileName(file.name);

    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.length === 0) {
        setError('No valid driver records were found in that spreadsheet.');
        setPreviewRows([]);
      } else {
        setPreviewRows(parsed);
      }
    } catch (err) {
      console.error(err);
      setError('Failed to parse file. Please make sure it matches the Excel format.');
      setPreviewRows([]);
    } finally {
      setIsParsing(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFile(file);
  };

  const confirmImport = () => {
    if (previewRows.length === 0) return;
    onImportRecords(previewRows, importMode);
    setPreviewRows([]);
    setFileName('');
  };

  return (
    <div className="import-card">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
            Upload Excel / CSV File
          </h2>
          <p style={{ fontSize: '0.84rem', marginTop: 2 }}>
            Automatically maps your spreadsheet columns, multi-line phone numbers, and vehicle categories.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={downloadExcelTemplate}
        >
          <Download size={15} /> Download Sample Template
        </button>
      </div>

      {/* Expected columns reference matching Image 5 */}
      <div className="detail-item">
        <span>Supported Excel Column Headers</span>
        <div className="column-chip-list" style={{ marginTop: 8 }}>
          {EXCEL_HEADERS.map((header) => (
            <span key={header} className="column-chip">
              {header}
            </span>
          ))}
        </div>
      </div>

      {error && (
        <div className="notice-bar" style={{ marginBottom: 0 }}>
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            style={{ color: '#FFFFFF' }}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Dropzone */}
      <div
        className={`dropzone ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          style={{ display: 'none' }}
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <UploadCloud size={38} strokeWidth={1.75} />
        <strong style={{ fontSize: '1rem' }}>
          {isParsing
            ? 'Reading spreadsheet...'
            : fileName
              ? `Selected: ${fileName}`
              : 'Click to choose or drag & drop Excel / CSV file here'}
        </strong>
        <span style={{ fontSize: '0.8rem' }}>Accepted formats: .xlsx, .xls, .csv</span>
        <span className="btn btn-primary btn-sm" style={{ marginTop: 4 }}>
          <FileSpreadsheet size={15} /> Browse File
        </span>
      </div>

      {/* Preview Table */}
      {previewRows.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <strong>
              Previewing {previewRows.length}{' '}
              {previewRows.length === 1 ? 'record' : 'records'} ready to import
            </strong>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label
                className={`check-pill ${importMode === 'append' ? 'active' : ''}`}
              >
                <input
                  type="radio"
                  name="import-mode"
                  checked={importMode === 'append'}
                  onChange={() => setImportMode('append')}
                  style={{ accentColor: importMode === 'append' ? '#FFFFFF' : '#000000' }}
                />
                Append to existing
              </label>
              <label
                className={`check-pill ${importMode === 'replace' ? 'active' : ''}`}
              >
                <input
                  type="radio"
                  name="import-mode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  style={{ accentColor: importMode === 'replace' ? '#FFFFFF' : '#000000' }}
                />
                Replace all records
              </label>
            </div>
          </div>

          <div className="table-wrap" style={{ maxHeight: 340, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>City / Area</th>
                  <th>Car Category</th>
                  <th>Number Plate</th>
                  <th>Phone(s)</th>
                  <th>WhatsApp</th>
                  <th>Category</th>
                  <th>Quality / Behavior</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.slice(0, 50).map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.name}</strong>
                    </td>
                    <td>
                      <div>{row.city}</div>
                      <div style={{ fontSize: '0.75rem' }}>{row.area}</div>
                    </td>
                    <td>{(row.vehicles || []).join(', ')}</td>
                    <td>
                      {row.numberPlate}
                      {row.vehicleNumber ? ` (${row.vehicleNumber})` : ''}
                    </td>
                    <td>{(row.phones || []).join(', ') || '—'}</td>
                    <td>{row.whatsapp || '—'}</td>
                    <td>{(row.categories || []).join(', ')}</td>
                    <td>
                      {row.vehicleQuality} / {row.driverBehavior}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {previewRows.length > 50 && (
            <span className="form-hint">
              Showing first 50 of {previewRows.length} rows in preview. All {previewRows.length} will be imported.
            </span>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setPreviewRows([]);
                setFileName('');
              }}
            >
              Discard Preview
            </button>
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={confirmImport}>
              <Check size={16} /> Import {previewRows.length} Records
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
