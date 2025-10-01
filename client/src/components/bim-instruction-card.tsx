import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronUp, Hand } from 'lucide-react';

export function BIMInstructionCard() {
  const [isExpanded, setIsExpanded] = useState(false);

  const bimSigns = [
    {
      word: 'hai',
      description: 'Open palm salute at forehead level',
      tips: 'All 5 fingers visible, hand near forehead, like a salute'
    },
    {
      word: 'ya',
      description: 'Thumb and pinky extended (shaka sign)',
      tips: 'Only thumb and pinky out, other fingers closed, horizontal spread'
    },
    {
      word: 'tidak',
      description: 'Single index finger pointing upward',
      tips: 'Only one finger pointing straight up, other fingers closed'
    },
    {
      word: 'terima kasih',
      description: 'Open palm near mouth or chin area',
      tips: '4-5 fingers visible, hand positioned near mouth/chin level'
    }
  ];

  return (
    <Card className="mx-4 mb-4 bg-green-50 border-green-200">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-green-900 flex items-center">
            <Hand className="w-4 h-4 mr-2" />
            Malay Sign Language Guide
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
          <div className="space-y-3">
            {bimSigns.map((sign, index) => (
              <div key={index} className="bg-white rounded-lg p-3 border border-green-100">
                <div className="flex items-start justify-between mb-1">
                  <h4 className="font-medium text-gray-900">{sign.word}</h4>
                  <span className="text-xs text-green-600 bg-green-100 px-2 py-1 rounded">
                    MSL
                  </span>
                </div>
                <p className="text-sm text-gray-700 mb-1">{sign.description}</p>
                <p className="text-xs text-gray-500 italic">{sign.tips}</p>
              </div>
            ))}
            
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 mt-4">
              <h4 className="text-sm font-medium text-green-800 mb-1">Live Model Active:</h4>
              <ul className="text-xs text-green-700 space-y-1">
                <li>• Enhanced for crowded/chaotic backgrounds</li>
                <li>• Dynamic thresholds adapt to background noise</li>
                <li>• Image preprocessing reduces background interference</li>
                <li>• Works in busy environments and varying lighting</li>
                <li>• Target signs: hai, terima kasih, ya, tidak</li>
              </ul>
            </div>
          </div>
        </CardContent>
      )}
    </Card>
  );
}