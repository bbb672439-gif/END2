import React, { useState } from 'react';
import { CreativeSettings } from '../hooks/useCreativeSettings';
import Modal from './ui/Modal';
import Button from './ui/Button';

// Icons
const TrashIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm4 0a1 1 0 012 0v6a1 1 0 11-2 0V8z" clipRule="evenodd" />
    </svg>
);

const CheckCircleIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
    </svg>
);

const ExclamationCircleIcon = () => (
     <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
    </svg>
);

const LoadingSpinner = () => (
     <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);

type TestStatus = 'idle' | 'testing' | 'success' | 'error';

interface CreativeApiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: CreativeSettings;
  setCustomApiKeys: (keys: string[]) => void;
  testApiKey: (key: string) => Promise<boolean>;
}

const CreativeApiSettingsModal: React.FC<CreativeApiSettingsModalProps> = ({ isOpen, onClose, settings, setCustomApiKeys, testApiKey }) => {
  const [testResults, setTestResults] = useState<Record<number, TestStatus>>({});

  const handleAddKey = () => {
    setCustomApiKeys([...settings.customApiKeys, '']);
  };

  const handleKeyChange = (index: number, value: string) => {
    const newKeys = [...settings.customApiKeys];
    newKeys[index] = value;
    setCustomApiKeys(newKeys);
    // Reset test status when key changes
    setTestResults(prev => ({ ...prev, [index]: 'idle' }));
  };

  const handleRemoveKey = (index: number) => {
    const newKeys = settings.customApiKeys.filter((_, i) => i !== index);
    setCustomApiKeys(newKeys);
    const newResults: Record<number, TestStatus> = {};
    Object.keys(testResults).forEach(keyIndexStr => {
      const keyIndex = parseInt(keyIndexStr, 10);
      if (keyIndex !== index) {
        newResults[keyIndex > index ? keyIndex - 1 : keyIndex] = testResults[keyIndex];
      }
    });
    setTestResults(newResults);
  };
  
  const handleTestKey = async (index: number) => {
    setTestResults(prev => ({...prev, [index]: 'testing'}));
    const key = settings.customApiKeys[index];
    const success = await testApiKey(key);
    setTestResults(prev => ({...prev, [index]: success ? 'success' : 'error'}));
  };

  const isAnyKeyConfigured = settings.customApiKeys.some(k => k.trim() !== '');

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Thiết Lập API Sáng Tạo">
      <div className="space-y-6">
        <div>
          <h3 className="text-xl font-rajdhani uppercase tracking-wider font-bold text-white mb-2">
            Danh sách khóa API (Gemini)
          </h3>
          <p className="text-sm text-[#a08cb6] mb-4">Các khóa này được dùng riêng cho tính năng "Sáng Tạo Nội Dung" và sẽ được luân phiên tự động nếu có lỗi.</p>
          <div className="space-y-3">
            {settings.customApiKeys.map((key, index) => (
              <div key={index} className="flex items-center gap-2 group">
                <span className="text-[#a08cb6] font-mono text-lg">{index + 1}.</span>
                <input
                  type="password"
                  placeholder="Nhập khóa API của bạn ở đây"
                  value={key}
                  onChange={(e) => handleKeyChange(index, e.target.value)}
                  className="flex-grow px-4 py-3 bg-[#120c18] border-2 border-[#3a2d47] rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-[#e02585] focus:border-[#e02585] transition-all"
                />
                <div className="flex-shrink-0 w-5 h-5 flex items-center justify-center">
                    {testResults[index] === 'testing' && <LoadingSpinner />}
                    {testResults[index] === 'success' && <CheckCircleIcon />}
                    {testResults[index] === 'error' && <ExclamationCircleIcon />}
                </div>
                <Button onClick={() => handleTestKey(index)} disabled={!key.trim() || testResults[index] === 'testing'} variant="secondary" className="!py-2 !px-3 !text-xs !w-auto">Kiểm tra</Button>
                <button 
                  onClick={() => handleRemoveKey(index)}
                  className="p-2 text-[#a08cb6] hover:text-red-500 hover:bg-red-500/10 rounded-full transition-colors"
                  aria-label={`Xóa khóa ${index + 1}`}
                >
                    <TrashIcon />
                </button>
              </div>
            ))}
             <Button onClick={handleAddKey} variant="primary" className="w-full mt-2">
                + Thêm khóa API
             </Button>
          </div>
        </div>

        <div className="pt-4">
           {!isAnyKeyConfigured && (
             <div className="text-yellow-300 text-sm bg-yellow-500/10 border border-yellow-500/30 p-3 rounded-lg mb-4 text-center">
                Tính năng "Sáng Tạo Nội Dung" sẽ không hoạt động cho đến khi bạn cung cấp ít nhất một khóa API hợp lệ.
             </div>
           )}
           <Button onClick={onClose} variant="secondary" className="w-full">
             Đóng
           </Button>
        </div>
      </div>
    </Modal>
  );
};

export default CreativeApiSettingsModal;
