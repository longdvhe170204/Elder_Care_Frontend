// Thân form của popup giữa màn chia ba cột từ 1024px, mỗi nhóm một cột để không phải cuộn (DESIGN.md 7.2
// popup-two-pane). Hẹp hơn thì các nhóm xếp dọc, thân cuộn.
export const POPUP_COLUMNS =
  'grid min-h-0 flex-1 content-start overflow-y-auto px-6 max-lg:divide-y lg:grid-cols-3 lg:divide-x lg:px-1 lg:[&>*]:px-5 lg:[&>*]:py-2 [&_[data-slot=field-set]]:gap-2.5 [&_legend]:mb-2'
