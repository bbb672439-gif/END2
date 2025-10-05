
import React from 'react';
import FormSection from './FormSection';
import TextareaField from '../ui/TextareaField';
import Button from '../ui/Button';
import { SparklesIcon } from '../icons/SparklesIcon';

interface CreativeContentFormProps {
    baseText: string;
    request: string;
    onBaseTextChange: (value: string) => void;
    onRequestChange: (value: string) => void;
    onGenerate: () => void;
    isLoading: boolean;
}

const CreativeContentForm: React.FC<CreativeContentFormProps> = ({ 
    baseText, 
    request, 
    onBaseTextChange, 
    onRequestChange, 
    onGenerate, 
    isLoading 
}) => {
    const handleGenerateClick = () => {
        if (!request.trim()) {
            alert('Vui lòng nhập yêu cầu sáng tạo.');
            return;
        }
        onGenerate();
    };

    return (
        <FormSection
            title="Sáng Tạo Nội Dung (AI)"
            description="Sử dụng AI để viết, phát triển hoặc tinh chỉnh bất kỳ loại văn bản nào. Kết quả có thể được chuyển vào ô Mô tả Bối cảnh."
        >
            <TextareaField
                label="Yêu cầu sáng tạo (*)"
                id="creative-request"
                placeholder="Nhập yêu cầu của bạn cho AI. Ví dụ: 'Hãy phát triển đoạn văn trên thành một bối cảnh thế giới chi tiết', 'Viết lại đoạn văn trên theo phong cách kinh dị', 'Tạo ra 5 tên nhân vật phù hợp với bối cảnh trên'..."
                value={request}
                onChange={e => onRequestChange(e.target.value)}
                rows={4}
                disabled={isLoading}
            />
            <TextareaField
                label="Văn bản nền (Tùy chọn)"
                id="creative-base-text"
                placeholder="Dán văn bản bạn muốn AI dựa vào để sáng tạo (ví dụ: một đoạn ý tưởng, một phần của câu chuyện...)"
                value={baseText}
                onChange={e => onBaseTextChange(e.target.value)}
                rows={6}
                disabled={isLoading}
            />
            <div className="flex justify-end">
                <Button
                    onClick={handleGenerateClick}
                    disabled={isLoading || !request.trim()}
                    variant="primary"
                    className="!py-2.5 !px-5 !text-base !w-auto inline-flex items-center gap-2"
                >
                    <SparklesIcon isLoading={isLoading} />
                    <span>{isLoading ? 'Đang Sáng Tạo...' : 'Sáng Tạo'}</span>
                </Button>
            </div>
        </FormSection>
    );
}

export default CreativeContentForm;
