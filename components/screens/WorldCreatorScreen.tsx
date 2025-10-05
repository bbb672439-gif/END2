

import React, { useState, useRef } from 'react';
import { useSettings } from '../../hooks/useSettings';
import Button from '../ui/Button';
import WorldInfoForm from '../world-creator/WorldInfoForm';
import CharacterInfoForm from '../world-creator/CharacterInfoForm';
import CreativeContentForm from '../world-creator/CreativeContentForm';
import CreativeResultModal from '../world-creator/CreativeResultModal';
import { WorldCreationState } from '../../types';
import * as WorldPresetService from '../../services/WorldPresetService';
import * as storytellerService from '../../services/GeminiStorytellerService';
import FormSection from '../world-creator/FormSection';
import TextareaField from '../ui/TextareaField';
import { useCreativeSettings } from '../../hooks/useCreativeSettings';
import CreativeApiSettingsModal from '../CreativeApiSettingsModal';


interface WorldCreatorScreenProps {
  onBackToMenu: () => void;
  onWorldCreated: (state: WorldCreationState) => void;
  settingsHook: ReturnType<typeof useSettings>;
}

const WorldCreatorScreen: React.FC<WorldCreatorScreenProps> = ({ onBackToMenu, onWorldCreated, settingsHook }) => {
  const [state, setState] = useState<WorldCreationState>({
    genre: '',
    description: '',
    isNsfw: true,
    narrativePerspective: 'Nhãn Quan Toàn Tri',
    character: {
      name: '',
      gender: 'Nam',
      customGender: '',
      personality: '',
      biography: '',
      skills: '',
    },
    journalText: '',
  });

  // State for creative content generation
  const [creativeBaseText, setCreativeBaseText] = useState('');
  const [creativeRequest, setCreativeRequest] = useState('');
  const creativeSettingsHook = useCreativeSettings();

  const [isCreativeLoading, setIsCreativeLoading] = useState(false);
  const [creativeResult, setCreativeResult] = useState('');
  const [isCreativeResultModalOpen, setIsCreativeResultModalOpen] = useState(false);
  const [isCreativeApiModalOpen, setIsCreativeApiModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleGenerateCreativeContent = async () => {
    const { geminiServiceForCreative, rotateCreativeApiKey, creativeSettings } = creativeSettingsHook;
    const validKeys = creativeSettings.customApiKeys.filter(k => k.trim() !== '');
    const maxRetries = validKeys.length > 0 ? validKeys.length : 1;

    // Use a local variable for the service to ensure it's fresh for each attempt in the loop
    let currentService = geminiServiceForCreative;

    if (!currentService && validKeys.length === 0) {
        alert("Vui lòng nhập Khóa API Sáng Tạo trong phần thiết lập để sử dụng tính năng này.");
        setIsCreativeApiModalOpen(true);
        return;
    }

    setIsCreativeLoading(true);

    for (let i = 0; i < maxRetries; i++) {
        try {
            if (!currentService) {
                 throw new Error("Dịch vụ AI Sáng tạo chưa sẵn sàng. Đang thử lại...");
            }

            const response = await storytellerService.generateCreativeContent(
                creativeBaseText, 
                creativeRequest, 
                state.journalText || '', 
                currentService, 
                state.isNsfw
            );
            setCreativeResult(response.text);
            setIsCreativeResultModalOpen(true);
            setIsCreativeLoading(false);
            return; // Success
        } catch (error: any) {
            const errorString = JSON.stringify(error) + (error.message || '');
            const isRateLimitError = errorString.includes('429') || errorString.includes('RESOURCE_EXHAUSTED');

            console.error(`Creative content generation failed (attempt ${i + 1}):`, error);

            // If it's a rate limit error and we have more keys to try, rotate and continue the loop.
            if (isRateLimitError && i < maxRetries - 1) {
                console.log("Rotating creative API key due to rate limit and retrying...");
                rotateCreativeApiKey();
                // A small delay to allow state update before next attempt, which re-creates the geminiService
                await new Promise(resolve => setTimeout(resolve, 100));
                // After rotation, the hook's `geminiServiceForCreative` will be a new instance.
                // We update our loop's `currentService` by re-assigning it.
                currentService = creativeSettingsHook.geminiServiceForCreative;
                continue; // Explicitly continue to the next iteration
            }

            // If it's not a rate limit error, or if we've run out of keys, show an error and stop.
            let alertMessage = `Đã xảy ra lỗi khi sáng tạo nội dung: ${error.message || 'Lỗi không xác định'}`;
            if (isRateLimitError) {
                 alertMessage = `Tất cả ${maxRetries} khóa API đều đã đạt đến giới hạn sử dụng hoặc gặp lỗi. Vui lòng thử lại sau hoặc thêm khóa mới.\n\nChi tiết lỗi cuối cùng: ${error.message}`;
            }
            alert(alertMessage);
            setIsCreativeLoading(false);
            return; // Exit the function
        }
    }
  };

  const handleAcceptCreativeResult = (resultText: string) => {
    setState(s => ({
        ...s,
        // 1. Nối tiếp (thay vì ghi đè) kết quả được chấp nhận vào mô tả bối cảnh chính
        description: s.description.trim() ? `${s.description}\n\n${resultText}` : resultText,
        // 2. Thêm văn bản nền đã dùng cho lần tạo này vào lịch sử nhật ký
        journalText: creativeBaseText.trim()
            ? (s.journalText ? `${s.journalText}\n\n---\n\n${creativeBaseText}` : creativeBaseText)
            : s.journalText,
    }));
    
    // 3. Xóa trường văn bản nền như yêu cầu
    setCreativeBaseText('');

    // 4. Giữ lại nội dung yêu cầu sáng tạo như yêu cầu.
    
    // 5. Đóng modal
    setIsCreativeResultModalOpen(false);
  };

  const handleCreateWorld = () => {
    // Basic validation could be added here
    onWorldCreated(state);
  };

  const handleSavePreset = () => {
    WorldPresetService.savePresetToFile(state);
  };

  const triggerFileLoad = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      try {
        const preset = await WorldPresetService.loadPresetFromFile(file);
        setState(preset);
      } catch (error: any) {
        alert(error.message || "Không thể tải file thiết lập.");
      } finally {
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    }
  };


  return (
    <div className="relative overflow-hidden min-h-screen bg-[#120c18] text-[#e8dff5] p-4 sm:p-6 md:p-8">
       <style>{`
        .theme-sensual-bg {
          background-image: radial-gradient(circle at top right, rgba(127, 59, 155, 0.4), transparent 40%),
                            radial-gradient(circle at bottom left, rgba(224, 37, 133, 0.3), transparent 50%);
        }
        .theme-h1 {
            text-shadow: 0 0 8px rgba(224, 37, 133, 0.8);
        }
        @keyframes fade-in-fast {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-fade-in-fast {
          animation: fade-in-fast 0.3s ease-out forwards;
        }
       `}</style>
      <div className="absolute inset-0 theme-sensual-bg"></div>
      <div className="relative max-w-4xl mx-auto">
        <header className="text-center my-8 animate-fade-in-down">
          <h1 className="text-4xl sm:text-5xl font-bold text-white tracking-wider theme-h1">Kiến Tạo Vị Diện</h1>
          <p className="text-lg text-[#a08cb6] mt-2">Nơi những thế giới táo bạo nhất được khai sinh.</p>
        </header>
        
        <main className="space-y-8">
          <WorldInfoForm state={state} setState={setState} settingsHook={settingsHook} />

          <CreativeContentForm 
            baseText={creativeBaseText}
            request={creativeRequest}
            onBaseTextChange={setCreativeBaseText}
            onRequestChange={setCreativeRequest}
            onGenerate={handleGenerateCreativeContent} 
            isLoading={isCreativeLoading} 
          />

          <CharacterInfoForm state={state} setState={setState} settingsHook={settingsHook} />
          
          <FormSection
            title="Nhật Ký Sáng Tạo"
            description="Lịch sử các văn bản nền đã được sử dụng. AI sẽ dựa vào đây để đảm bảo tính nhất quán của cốt truyện."
          >
              <TextareaField
                  label="Lịch sử"
                  id="journal-display"
                  value={state.journalText || ''}
                  readOnly
                  rows={8}
                  className="bg-black/20 text-gray-400 custom-scrollbar"
              />
          </FormSection>

          <FormSection
            title="Thiết Lập API Sáng Tạo"
            description="Cung cấp khóa API riêng cho tính năng 'Sáng Tạo Nội Dung'. Khóa này hoạt động độc lập, cho phép sáng tạo không giới hạn và không phụ thuộc vào thiết lập API chính của ứng dụng."
          >
            <Button onClick={() => setIsCreativeApiModalOpen(true)} variant="secondary">
              Quản lý khóa API Sáng Tạo
            </Button>
          </FormSection>

          <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".json" className="hidden" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
             <Button onClick={handleSavePreset} variant="secondary">Lưu Thiết Lập</Button>
             <Button onClick={triggerFileLoad} variant="secondary">Tải Thiết Lập</Button>
             <Button onClick={onBackToMenu} variant="secondary">Quay về Menu</Button>
             <Button onClick={handleCreateWorld}>Tạo Thế Giới</Button>
          </div>
        </main>

        <CreativeResultModal
            isOpen={isCreativeResultModalOpen}
            onClose={() => setIsCreativeResultModalOpen(false)}
            onConfirm={handleAcceptCreativeResult}
            resultText={creativeResult}
        />
        <CreativeApiSettingsModal
            isOpen={isCreativeApiModalOpen}
            onClose={() => setIsCreativeApiModalOpen(false)}
            settings={creativeSettingsHook.creativeSettings}
            setCustomApiKeys={creativeSettingsHook.setCreativeApiKeys}
            testApiKey={creativeSettingsHook.testApiKey}
        />
      </div>
    </div>
  );
};


export default WorldCreatorScreen;
