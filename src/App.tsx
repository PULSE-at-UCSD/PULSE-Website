import {Routes, Route} from 'react-router'
import Homepage from './Pages/Homepage'
import OurMissionpage from './Pages/OurMissionpage'
import Boardpage from './Pages/Boardpage'
import Eventspage from './Pages/Eventspage'
import NotFoundPage from './Pages/NotFoundPage'
import usePageLoader from './Components/usePageLoader'
import useScrollToTop from './Components/useScrollToTop'
function App() {
    usePageLoader();
    useScrollToTop();
    return (
        <div className='flex flex-col bg-banig min-h-screen m-0'>
            <Routes>
                <Route index element={<Homepage/>}/>
                <Route path="our-mission" element={<OurMissionpage/>}/>
                <Route path="board" element={<Boardpage/>}/>
                <Route path="events" element={<Eventspage/>}/>
                <Route path="*" element={<NotFoundPage/>}/>
            </Routes>
        </div>
  )
}

export default App

