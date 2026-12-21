import React, { useState } from 'react';
import { serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Eye, EyeOff, Shield } from 'lucide-react';
import { DEFAULT_SCHOOL_PROFILE } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { handleFirestoreError, OperationType, schoolDoc } from '../lib/firebase';

type ToggleModuleKey =
  | 'letterhead'
  | 'sip'
  | 'students'
  | 'calendar'
  | 'custom_records'
  | 'library';

type ToggleField =
  | 'allowParentsLetterhead'
  | 'allowSmcPtaLetterhead'
  | 'allowParentsSip'
  | 'allowSmcPtaSip'
  | 'allowParentsStudents'
  | 'allowSmcPtaStudents'
  | 'allowParentsCalendar'
  | 'allowSmcPtaCalendar'
  | 'allowParentsCustomRecords'
  | 'allowSmcPtaCustomRecords'
  | 'allowParentsLibrary'
  | 'allowSmcPtaLibrary';

const MODULE_TOGGLE_CONFIG: Record<
  ToggleModuleKey,
  { parentField: ToggleField; smcField: ToggleField; labelNp: string }
> = {
  letterhead: {
    parentField: 'allowParentsLetterhead',
    smcField: 'allowSmcPtaLetterhead',
    labelNp: 'लेटरहेड (Module 2)',
  },
  sip: {
    parentField: 'allowParentsSip',
    smcField: 'allowSmcPtaSip',
    labelNp: 'SIP योजना (Module 3)',
  },
  students: {
    parentField: 'allowParentsStudents',
    smcField: 'allowSmcPtaStudents',
    labelNp: 'विद्यार्थी संख्या र विवरण (Module 8)',
  },
  calendar: {
    parentField: 'allowParentsCalendar',
    smcField: 'allowSmcPtaCalendar',
    labelNp: 'शैक्षिक कार्यपात्रो (Calendar)',
  },
  custom_records: {
    parentField: 'allowParentsCustomRecords',
    smcField: 'allowSmcPtaCustomRecords',
    labelNp: 'Custom Records (अनुकूल रेकर्ड)',
  },
  library: {
    parentField: 'allowParentsLibrary',
    smcField: 'allowSmcPtaLibrary',
    labelNp: 'पुस्तकालय र जिन्सी सूची',
  },
};

interface ModuleAccessToggleBarProps {
  moduleKey: ToggleModuleKey;
  compact?: boolean;
}

export function ModuleAccessToggleBar({ moduleKey, compact = false }: ModuleAccessToggleBarProps) {
  const { schoolProfile, isStaff, isAdminOrHead, user, notify } = usePortal();
  const [savingKey, setSavingKey] = useState<string | null>(null);

  if (!isStaff) return null;

  const { parentField, smcField, labelNp } = MODULE_TOGGLE_CONFIG[moduleKey];

  const allowParents = Boolean(schoolProfile[parentField]);
  const allowSmcPta = Boolean(schoolProfile[smcField]);

  const toggleFlag = async (
    field: ToggleField,
    currentVal: boolean,
    audienceNp: string
  ) => {
    setSavingKey(field);
    const nextVal = !currentVal;
    const ref = schoolDoc('schoolProfile', 'main');
    try {
      await updateDoc(ref, {
        [field]: nextVal,
        updatedBy: user?.uid || 'staff',
        updatedAt: serverTimestamp(),
      });
      notify(
        `${labelNp}: ${audienceNp} का लागि हेर्ने अनुमति ${nextVal ? 'खुल्यो (ON)' : 'बन्द गरियो (OFF)'}।`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('No document to update') || msg.includes('not-found')) {
        if (isAdminOrHead) {
          try {
            await setDoc(ref, {
              ...DEFAULT_SCHOOL_PROFILE,
              ...schoolProfile,
              [field]: nextVal,
              updatedBy: user?.uid || 'admin',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            notify(
              `${labelNp}: ${audienceNp} का लागि हेर्ने अनुमति ${nextVal ? 'खुल्यो (ON)' : 'बन्द गरियो (OFF)'}।`,
              'success'
            );
            return;
          } catch (createErr) {
            handleFirestoreError(createErr, OperationType.WRITE, 'schoolProfile/main');
          }
        } else {
          notify('पहिले प्रधानाध्यापक (Head Teacher) वा Developer ले School Profile एकपटक सेभ गर्नुपर्छ।', 'error');
          return;
        }
      }
      handleFirestoreError(err, OperationType.UPDATE, 'schoolProfile/main');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div
      className={`bg-slate-50 border border-slate-200 rounded-xl no-print ${
        compact ? 'p-3.5' : 'px-4 py-3'
      } flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
    >
      <div className="flex items-start gap-2.5">
        <Shield className="w-4 h-4 text-[#0f2744] shrink-0 mt-0.5" />
        <div>
          <p className="text-xs font-bold text-slate-900">
            {labelNp} हेर्ने अनुमति नियन्त्रण (Focal Person / Head Teacher / Staff)
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            अभिभावक र SMC/PTA ले हेर्न पाउने/नपाउने यहाँबाट तुरुन्तै ON / OFF गर्नुहोस् (सम्पादन अधिकार स्टाफलाई मात्र)।
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={savingKey !== null}
          onClick={() => void toggleFlag(parentField, allowParents, 'अभिभावक (Parents)')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
            allowParents
              ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
          }`}
        >
          {allowParents ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>Parents: {allowParents ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          disabled={savingKey !== null}
          onClick={() => void toggleFlag(smcField, allowSmcPta, 'SMC / PTA')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
            allowSmcPta
              ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
          }`}
        >
          {allowSmcPta ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>SMC / PTA: {allowSmcPta ? 'ON' : 'OFF'}</span>
        </button>
      </div>
    </div>
  );
}
