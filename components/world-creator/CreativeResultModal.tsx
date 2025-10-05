
import React from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';

interface CreativeResultModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (resultText: string) => void;
    resultText: string;
}

const CreativeResultModal: React.FC<CreativeResultModalProps> = ({ isOpen, onClose, onConfirm, resultText }) => {
    
    const handleConfirm = () => {
        onConfirm(resultText);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Kết Quả Sáng Tạo">
            <div className="space-y-4">
                <div className="max-h-[60vh] overflow-y-auto p-4 bg-black/20 rounded-lg border border-[#3a2d47] custom-scrollbar">
                    <p className="whitespace-pre-wrap text-white">{resultText}</p>
                </div>
                <div className="flex flex-col sm:flex-row-reverse gap-4 pt-2">
                    <Button onClick={handleConfirm} variant="primary">Sử dụng kết quả này</Button>
                    <Button onClick={onClose} variant="secondary">Đóng</Button>
                </div>
            </div>
        </Modal>
    );
}

export default CreativeResultModal;
