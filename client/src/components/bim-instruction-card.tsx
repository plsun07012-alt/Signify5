import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronUp, Hand } from 'lucide-react';

export function BIMInstructionCard() {
  const [isExpanded, setIsExpanded] = useState(false);

  const bimSigns = [
    {
      word: 'hai',
      description: 'Raise your hand and wave gently side to side',
      tips: 'Keep hand visible, wave slowly and clearly'
    },
    {
      word: 'ya',
      description: 'Make a thumbs up gesture with your hand',
      tips: 'Keep thumb clearly pointed up, hold steady'
    },
    {
      word: 'tidak',
      description: 'Shake your head side to side or wave hand horizontally',
      tips: 'Clear side-to-side motion, face the camera'
    },
    {
      word: 'terima kasih',
      description: 'Bow your head slightly or bring hands together',
      tips: 'Gentle bow motion, hands visible if used'
    }
  ];

  return (
    <Card className="mx-4 mb-4 bg-green-50 border-green-200">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-green-900 flex items-center">
            <Hand className="w-4 h-4 mr-2" />
            BIM Demo Mode Active
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
            className="h-6 w-6 p-0 text-green-600 hover:text-green-800"
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </Button>
        </div>
      </CardHeader>
      
      {isExpanded && (
        <CardContent className="pt-0">
          <div className="bg-green-100 border border-green-300 rounded-lg p-3 mb-3">
            <p className="text-sm text-green-800">
              <strong>Demo Mode:</strong> The app automatically cycles through BIM signs every 7-8 seconds for demonstration. Watch the camera view for detections!
            </p>
          </div>
          <div className="space-y-3">
            {bimSigns.map((sign, index) => (
              <div key={index} className="bg-white rounded-lg p-3 border border-green-100">
                <div className="flex items-start justify-between mb-1">
                  <h4 className="font-medium text-gray-900">{sign.word}</h4>
                  <span className="text-xs text-green-600 bg-green-100 px-2 py-1 rounded">
                    BIM
                  </span>
                </div>
                <p className="text-sm text-gray-700 mb-1">{sign.description}</p>
                <p className="text-xs text-gray-500 italic">{sign.tips}</p>
              </div>
            ))}
            
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 mt-4">
              <h4 className="text-sm font-medium text-red-800 mb-1">Model Status:</h4>
              <ul className="text-xs text-red-700 space-y-1">
                <li>• Machine learning model needs to be properly configured</li>
                <li>• Currently only shows "No sign detected" (waiting for real model)</li>
                <li>• Need a working Teachable Machine model URL for BIM detection</li>
                <li>• Once connected, the app will detect real BIM signs from your camera</li>
                <li>• Target signs: hai, terima kasih, ya, tidak</li>
              </ul>
            </div>
          </div>
        </CardContent>
      )}
    </Card>
  );
}