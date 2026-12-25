// Written by the savings screen
export const SAVING_CATEGORIES = {
  deposit: 'Gửi tiết kiệm',
  withdraw: 'Rút tiết kiệm',
  interest: 'Lãi tiết kiệm', // real income, so it does count in the statistics
};

// Money that only changes place (debts, savings) is neither earned nor spent
const NON_STATS_CATEGORIES = [
  'Đi vay', 'Nợ', 'Trả nợ', 'Vay', 'Cho vay',
  SAVING_CATEGORIES.deposit, SAVING_CATEGORIES.withdraw,
];

export const countsInStats = (category: string): boolean => !NON_STATS_CATEGORIES.includes(category);
