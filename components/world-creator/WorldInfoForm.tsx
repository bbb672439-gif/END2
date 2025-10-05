
import React, { useState } from 'react';
import { WorldCreationState } from '../../types';
import FormSection from './FormSection';
import TextareaField from '../ui/TextareaField';
import ToggleSwitch from '../ui/ToggleSwitch';
import { useSettings } from '../../hooks/useSettings';
import { SparklesIcon } from '../icons/SparklesIcon';
import { GoogleGenAI, HarmCategory, HarmBlockThreshold } from '@google/genai';
import Button from '../ui/Button';

interface WorldInfoFormProps {
    state: WorldCreationState;
    setState: React.Dispatch<React.SetStateAction<WorldCreationState>>;
    settingsHook: ReturnType<typeof useSettings>;
}

const WorldInfoForm: React.FC<WorldInfoFormProps> = ({ state, setState, settingsHook }) => {
    const [isLoading, setIsLoading] = useState(false);
    const { geminiService } = settingsHook;

    const handleGenerateDescription = async () => {
        if (!geminiService) {
            alert("Dịch vụ AI chưa sẵn sàng.");
            return;
        }
        if (!state.description.trim()) {
            alert("Vui lòng nhập một vài ý tưởng vào ô Mô tả Bối Cảnh trước khi tạo.");
            return;
        }

        setIsLoading(true);

        const basePrompt = `Bạn là một AI biên kịch và xây dựng thế giới. Nhiệm vụ của bạn là đọc một ý tưởng ban đầu từ người dùng và phát triển nó thành một bối cảnh thế giới hoàn chỉnh, chi tiết và lôi cuốn.

**Yêu cầu:**
1.  **Tôn trọng ý tưởng gốc:** Giữ lại và làm sâu sắc thêm tất cả các yếu tố cốt lõi mà người dùng đã cung cấp (tên địa danh, nhân vật, sự kiện, khái niệm...).
2.  **Làm phong phú:** Mở rộng các chi tiết, lấp đầy những khoảng trống một cách logic và sáng tạo để tạo ra một bức tranh toàn cảnh sống động.
3.  **Cấu trúc hóa:** Sắp xếp lại thông tin thành một đoạn văn xuôi mạch lạc, có cấu trúc rõ ràng (ví dụ: giới thiệu chung, địa lý, chính trị, văn hóa, các yếu tố đặc trưng...), nhưng CHỈ dựa trên những gì người dùng đã cung cấp hoặc suy luận logic từ đó.
4.  **TUYỆT ĐỐI CẤM:** Không được tự ý thêm vào các khái niệm, yếu tố, hoặc chi tiết hoàn toàn mới mà không có trong hoặc không liên quan trực tiếp đến ý tưởng gốc của người dùng. Mục tiêu là phát triển, không phải thay thế.

**Ý tưởng ban đầu của người dùng:**
---
${state.description}
---

Hãy bắt đầu phát triển ý tưởng trên thành một bối cảnh thế giới hoàn chỉnh.`;

        let prompt = basePrompt;
        if (state.isNsfw) {
            prompt += "\n\nQuan trọng: Vì đây là thế giới 18+, hãy lồng ghép các yếu tố trưởng thành, nhục dục, hoặc bạo lực một cách tự nhiên vào các khía cạnh trên (ví dụ: một xã hội tôn thờ khoái lạc, một phe phái chính trị tàn bạo, các phong tục văn hóa nhạy cảm).";
        }
        
        try {
            const safetySettings = state.isNsfw ? [
                { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
                { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            ] : [];

            const response = await geminiService.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: prompt,
                config: {
                    safetySettings: safetySettings,
                },
            });
            const text = response.text;
            setState(s => ({ ...s, description: text }));
        } catch (error) {
            console.error("Error generating world description:", error);
            alert("Đã xảy ra lỗi khi tạo mô tả. Vui lòng thử lại.");
        } finally {
            setIsLoading(false);
        }
    }
    
    return (
        <FormSection title="Bối Cảnh Thế Giới" description="Mô tả thế giới của bạn. AI sẽ dựa vào đây để tạo ra nhân vật và bắt đầu câu chuyện.">
            <div>
                <TextareaField
                    label="Mô tả Bối Cảnh"
                    id="description"
                    placeholder="Mô tả chi tiết về bối cảnh, lịch sử, các thế lực chính... hoặc để AI hỗ trợ."
                    value={state.description}
                    onChange={e => setState(s => ({ ...s, description: e.target.value }))}
                    rows={8}
                />
                 <div className="mt-2 flex justify-end">
                    <Button
                        onClick={handleGenerateDescription}
                        disabled={isLoading}
                        variant="secondary"
                        className="!py-2 !px-4 !text-sm !w-auto inline-flex items-center gap-2"
                    >
                        <SparklesIcon isLoading={isLoading} />
                        <span>{isLoading ? 'Đang sáng tạo...' : 'AI Hỗ trợ Bối cảnh'}</span>
                    </Button>
                </div>
            </div>
            <ToggleSwitch
                label="Chế độ 18+ (NSFW)"
                id="nsfw-toggle"
                enabled={state.isNsfw}
                setEnabled={enabled => setState(s => ({ ...s, isNsfw: enabled }))}
                description="Cốt truyện sẽ chứa các tình huống và mô tả tình dục không che đậy."
            />
        </FormSection>
    )
}

export default WorldInfoForm;
