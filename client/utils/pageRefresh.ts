// Page refresh utilities for admin dashboard

export const refreshWholePage = () => {
  window.location.reload();
};

export const refreshPageWithConfirmation = () => {
  if (
    confirm(
      "Are you sure you want to refresh the entire page? Any unsaved changes will be lost.",
    )
  ) {
    window.location.reload();
  }
};

export const forceRefreshPage = () => {
  // Force refresh bypassing cache
  window.location.reload();
};

export const redirectAndRefresh = (path: string = "/admin") => {
  window.location.href = path;
};
