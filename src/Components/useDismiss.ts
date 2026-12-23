import { useEffect, type RefObject } from 'react'

// Calls onClose(e) on a click outside ref's element or on Escape, while isOpen
export default function useDismiss(
    ref: RefObject<HTMLElement | null>,
    isOpen: boolean,
    onClose: (e: MouseEvent | KeyboardEvent) => void,
) {
    useEffect(() => {
        if (!isOpen) return;

        function handleClickOutside(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) onClose(e);
        }
        function handleEscape(e: KeyboardEvent) {
            if (e.key === 'Escape') onClose(e);
        }

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [ref, isOpen, onClose]);
}
