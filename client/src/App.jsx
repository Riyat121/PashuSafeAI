import { Toaster } from 'react-hot-toast';
import AppRoutes from './routes/AppRoutes.jsx';

function App() {
  return (
    <>
      <AppRoutes />
      <Toaster
        position="bottom-right"
        toastOptions={{
          duration: 4000,
          style: {
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            color: '#111827',
            fontSize: '13px',
          },
        }}
      />
    </>
  );
}

export default App;
